"""Unit tests for score.py:  python -m unittest test_score"""
import unittest

from score import PRESIDIO_MAP, REDACTOR_MAP, covered, luhn_valid, map_preds, ratios, score, shape


def span(text, value, label, nth=0, **extra):
    start = -1
    for _ in range(nth + 1):
        start = text.index(value, start + 1)
    return {"start": start, "end": start + len(value), "label": label, **extra}


class ScoreTest(unittest.TestCase):
    TEXT = "Mail ann@example.com or call +44 20 7946 0958. Account 123-456-7890. Card 4242 4242 4242 4241."

    def run_score(self, gold_spans, pred_spans, mapping=REDACTOR_MAP, threshold=None):
        gold = {"r1": {"id": "r1", "locale": "intl", "format": "unstructured", "spans": gold_spans}}
        records = {"r1": {"id": "r1", "text": self.TEXT}}
        preds = {"r1": {"id": "r1", "spans": pred_spans}}
        return score(gold, records, preds, mapping, threshold)

    def test_hits_misses_and_false_positives(self):
        t = self.TEXT
        gold = [span(t, "ann@example.com", "email"), span(t, "+44 20 7946 0958", "phone_number"),
                span(t, "123-456-7890", "account_number"), span(t, "4242 4242 4242 4241", "credit_debit_card")]
        pred = [span(t, "ann@example.com", "email"), span(t, "123-456-7890", "phone")]
        r = self.run_score(gold, pred)
        a = r["all"]
        self.assertEqual((a["email"]["gold"], a["email"]["tp_gold"], a["email"]["exact"]), (1, 1, 1))
        # The international phone number was missed; the account number flagged as a phone is a
        # false positive, but on other PII, not on harmless text
        self.assertEqual((a["phone"]["gold"], a["phone"]["tp_gold"], a["phone"]["pred"], a["phone"]["tp_pred"]), (1, 0, 1, 0))
        self.assertEqual((a["phone"]["fp_other_pii"], a["phone"]["fp_not_pii"]), (1, 0))
        self.assertEqual(r["missed_formats"]["phone"], [("+9 9 9 9", 1)])
        self.assertEqual(r["false_positives_were"]["phone"], [("account_number", 1)])
        # The card fails Luhn, so it isn't in the Luhn-valid row; account_number isn't a scored type
        self.assertNotIn("credit_card_luhn", a)
        self.assertEqual(r["any_pii"], {"gold": 4, "touched": 2})
        m = ratios(a["phone"])
        self.assertEqual((m["precision"], m["recall"], m["f1"]), (0.0, 0.0, 0.0))

    def test_overlap_counts_but_exact_needs_the_same_boundaries(self):
        t = self.TEXT
        gold = [span(t, "+44 20 7946 0958", "phone_number")]
        pred = [span(t, "20 7946 0958", "phone")]
        a = self.run_score(gold, pred)["all"]["phone"]
        self.assertEqual((a["tp_gold"], a["exact"], a["hidden"]), (1, 0, 0))  # "+44 " is still visible

    def test_hidden_counts_coverage_by_any_type(self):
        t = self.TEXT
        gold = [span(t, "+44 20 7946 0958", "phone_number")]
        pred = [span(t, "+44 20", "ipv4"), span(t, "20 7946 0958", "credit_card")]
        a = self.run_score(gold, pred)["all"]["phone"]
        self.assertEqual((a["tp_gold"], a["hidden"]), (0, 1))

    def test_presidio_labels_threshold_and_ipv6(self):
        text = "IP 10.0.0.1 and fe80::1 and ann@example.com"
        preds = [span(text, "10.0.0.1", "IP_ADDRESS", score=0.6), span(text, "fe80::1", "IP_ADDRESS", score=0.6),
                 span(text, "ann@example.com", "EMAIL_ADDRESS", score=1.0), span(text, "IP", "PERSON", score=0.3)]
        mapped = map_preds(preds, PRESIDIO_MAP, text)
        self.assertEqual([p["type"] for p in mapped], ["ipv4", None, "email", None])
        self.assertEqual(len(map_preds(preds, PRESIDIO_MAP, text, threshold=0.5)), 3)

    def test_a_record_with_no_output_is_counted_as_failed(self):
        r = self.run_score([span(self.TEXT, "ann@example.com", "email")], None)
        self.assertEqual((r["failed_records"], r["all"]["email"]["tp_gold"]), (1, 0))

    def test_helpers(self):
        self.assertTrue(luhn_valid("4242 4242 4242 4242"))
        self.assertFalse(luhn_valid("4242 4242 4242 4241"))
        self.assertFalse(luhn_valid("123"))
        self.assertEqual(shape("+1 (555) 010-0199"), "+9 (9) 9-9")
        self.assertEqual(shape("sk_live_ab12"), "a_a_a9")
        self.assertTrue(covered({"start": 0, "end": 10}, [{"start": 4, "end": 10}, {"start": 0, "end": 5}]))
        self.assertFalse(covered({"start": 0, "end": 10}, [{"start": 0, "end": 4}, {"start": 5, "end": 10}]))


if __name__ == "__main__":
    unittest.main()
