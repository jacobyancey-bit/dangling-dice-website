import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import { scrubHipaaTelemetry, isPhiKey } from '../engines/privacy.js';

process.env.NODE_ENV = 'test';
const { default: v1Routes } = await import('../routes/v1Compute.js');

describe('hipaa-scrub (apps/api/engines/privacy.js scrubHipaaTelemetry)', () => {
  it('HIPAA-01: the spec\'s own example no longer leaks patientName', () => {
    const out = scrubHipaaTelemetry({
      payload: { event: 'dosage_logged', patientName: 'John Doe', dosageMg: 25, fbclid: 'IwAR123' },
      queryUrl: 'https://app.titrate.health/log?utm_source=meta&fbclid=IwAR999&gclid=Cj0KCQ',
    });
    assert.deepEqual(out.sanitizedPayload, { event: 'dosage_logged', dosageMg: 25 });
    assert.deepEqual(out.strippedPhiFields, ['patientName']);
    assert.equal(out.sanitizedUrl, 'https://app.titrate.health/log?utm_source=meta');
  });

  it('HIPAA-02: identifiers are recognized in camelCase, snake_case, kebab-case, spaced and upper-case names', () => {
    for (const key of ['patientName', 'patient_name', 'first-name', 'Last Name', 'FULL_NAME', 'name', 'email', 'contactEmail',
      'emailAddress', 'phone', 'phoneNumber', 'mobile', 'fax', 'address', 'homeAddress', 'street', 'city', 'zip', 'zipCode',
      'postal_code', 'dob', 'dateOfBirth', 'birthdate', 'ssn', 'SSN', 'ssnLast4', 'socialSecurityNumber', 'mrn',
      'medicalRecordNumber', 'healthPlanId', 'insuranceId', 'memberId', 'accountNumber', 'licenseNumber', 'deviceId',
      'ipAddress', 'ip', 'macAddress', 'latitude', 'lng', 'diagnosis', 'medications', 'prescription', 'icd10', 'bmi',
      'username', 'patientId', 'age']) {
      assert.equal(isPhiKey(key), true, key);
    }
  });

  it('HIPAA-03: ordinary analytics fields are kept, including names that merely contain a short token', () => {
    for (const key of ['event', 'eventName', 'className', 'dosageMg', 'timestamp', 'sessionId', 'appVersion', 'screen',
      'durationMs', 'status', 'step', 'platform', 'locale', 'country', 'state', 'page', 'utm_source', 'description',
      'ipsum', 'shipping', 'cityscape_theme']) {
      assert.equal(isPhiKey(key), false, key);
    }
  });

  it('HIPAA-04: nested objects and arrays are scrubbed, with each removed path reported', () => {
    const out = scrubHipaaTelemetry({ payload: {
      visit: { patient: { firstName: 'Ann', vitals: { bmi: 31, pulse: 72 } } },
      entries: [{ ssn: '123-45-6789', dose: 5 }, { dose: 10, phone: '555-010-0199' }],
    } });
    assert.deepEqual(out.sanitizedPayload, { visit: { patient: { vitals: { pulse: 72 } } }, entries: [{ dose: 5 }, { dose: 10 }] });
    assert.deepEqual(out.strippedPhiFields, ['visit.patient.firstName', 'visit.patient.vitals.bmi', 'entries[0].ssn', 'entries[1].phone']);
  });

  it('HIPAA-05: identifiers inside kept text values are redacted', () => {
    const out = scrubHipaaTelemetry({ payload: {
      notes: 'Pt called from (555) 010-0199, SSN 123-45-6789, email ann@example.com.',
      tags: ['follow-up', 'reach me at ann@example.com'],
      step: 'intake',
    } });
    assert.equal(out.sanitizedPayload.notes, 'Pt called from [REDACTED_PHONE], SSN [REDACTED_SSN], email [REDACTED_EMAIL].');
    assert.deepEqual(out.sanitizedPayload.tags, ['follow-up', 'reach me at [REDACTED_EMAIL]']);
    assert.equal(out.sanitizedPayload.step, 'intake');
    assert.deepEqual(out.redactedValueFields, ['notes', 'tags[1]']);
  });

  it('HIPAA-06: identifying query parameters are removed from queryUrl along with click IDs', () => {
    const out = scrubHipaaTelemetry({ payload: {}, queryUrl: 'https://clinic.example/portal?page=2&email=a%40b.co&dob=1990-01-01&gclid=x&utm_campaign=spring' });
    assert.equal(out.sanitizedUrl, 'https://clinic.example/portal?page=2&utm_campaign=spring');
    assert.deepEqual(out.strippedPhiFields, ['url:email', 'url:dob']);
    assert.deepEqual(out.strippedAdTrackerParams, ['url:gclid']);
  });

  it('HIPAA-07: the response makes no blanket "HIPAA safe" claim', () => {
    const out = scrubHipaaTelemetry({ payload: { event: 'x' } });
    assert.equal('hipaaSafeForAnalytics' in out, false);
    assert.deepEqual(Object.keys(out).sort(), ['redactedValueFields', 'sanitizedPayload', 'sanitizedUrl', 'strippedAdTrackerParams', 'strippedPhiFields']);
  });
});

describe('POST /v1/privacy/hipaa-scrub', () => {
  let server;
  let base;
  before(async () => {
    const app = express();
    app.use(express.json());
    app.use('/v1', v1Routes);
    server = await new Promise((resolve) => { const s = app.listen(0, '127.0.0.1', () => resolve(s)); });
    base = `http://127.0.0.1:${server.address().port}`;
  });
  after(() => new Promise((r) => server.close(r)));

  it('HIPAA-08: the endpoint returns the scrubbed payload; medicalNotes text is redacted', async () => {
    const post = (body) => fetch(`${base}/v1/privacy/hipaa-scrub`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }).then((r) => r.json());
    const a = await post({ payload: { event: 'dosage_logged', patientName: 'John Doe', dosageMg: 25 } });
    assert.deepEqual(a.data.sanitizedPayload, { event: 'dosage_logged', dosageMg: 25 });
    assert.equal('hipaaSafeForAnalytics' in a.data, false);
    const b = await post({ medicalNotes: 'MRN 98412, SSN 123-45-6789' });
    assert.equal(b.data.sanitizedPayload.notes, 'MRN 98412, SSN [REDACTED_SSN]');
  });
});
