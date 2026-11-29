/**
 * Dangling Dice Gaming Lab™ — Master Game Profiles, Settings, Configs & Gear Directory
 */

// Test status of a game's profile. Anything other than "untested" must carry gamePatch, testedOn,
// tester and results (enforced by apps/api/tests/gamesData.test.js).
export const EVIDENCE_LABELS = {
  untested: 'Untested starting point',
  measured: 'Measured',
  'blind-tested': 'Blind-tested',
};

export const GAMES_CATALOG = [
  {
    id: 'warzone',
    title: 'Call of Duty: Warzone & BO6',
    shortName: 'Warzone',
    genre: 'Battle Royale / FPS',
    engine: 'IW 9.0 / CoD Engine',
    summary: 'Boosts the low thump and upper-mid scuff of footsteps, pulls back explosion rumble. Includes controller deadzones and a config file.',
    evidence: {
      // 'untested' | 'measured' | 'blind-tested'. See docs/trust-plan.md (Phase 2) before changing.
      status: 'untested',
      gamePatch: null,
      testedOn: null,
      tester: null,
      headphones: [],
      results: null,
      changelog: [],
    },
    audioProfile: {
      profileName: 'Footstep Clarity & Audio Occlusion Tamer',
      targetMix: 'Headphone Bass Boost',
      description: 'Isolates enemy tactical sprint footsteps while dampening ear-piercing airstrikes and gunshot sibilance.',
      bands: [
        { freq: '32Hz', gain: -3, type: 'Low Cut' },
        { freq: '64Hz', gain: 0, type: 'Flat' },
        { freq: '125Hz', gain: 6, type: 'Boost' },
        { freq: '250Hz', gain: -4, type: 'Cut' },
        { freq: '500Hz', gain: -2, type: 'Cut' },
        { freq: '1kHz', gain: 1, type: 'Flat' },
        { freq: '2kHz', gain: 3, type: 'Boost' },
        { freq: '3.8kHz', gain: 7, type: 'Peak' },
        { freq: '8kHz', gain: -5, type: 'Cut' },
        { freq: '16kHz', gain: -2, type: 'Cut' },
      ],
    },
    controllerProfile: {
      profileName: 'Dynamic Micro-Aim & Hair Trigger Tuning',
      curveType: 'Dynamic (Reverse S-Curve)',
      leftStickDeadzoneMin: '0.03 (3%)',
      rightStickDeadzoneMin: '0.02 (2%)',
      stickDeadzoneMax: '0.99',
      leftTriggerDeadzone: '0.00 (Minimal travel)',
      rightTriggerDeadzone: '0.00 (Minimal travel)',
      horizontalSens: '6 - 7 (Competitive Standard)',
      verticalSens: '6 - 7 (1.00 ADS Multiplier)',
      aimAssistType: 'Default or Black Ops (Strongest rotational pull)',
      ds4xmlSnippet: `<LeftDeadzone>3</LeftDeadzone><RightDeadzone>2</RightDeadzone><SensitivityCurve>Dynamic</SensitivityCurve>`,
    },
    configProfile: {
      fileName: 'options.3.cod24.cst',
      targetPath: 'Documents/Call of Duty/players/options.3.cod24.cst',
      fileContent: `// Dangling Dice Gaming Lab™ — Warzone Max FPS & Input Latency Tweak
RendererWorkerCount: 6 // Match physical CPU cores
VideoMemoryScale: 0.80
NvidiaReflex: "On + Boost"
SpotCache: "Ultra" // Helps reduce micro-stutter when firing
ClutterMaxDistance: "Short"
ParticleLighting: "Low"
Tessellation: "Off"
VolumetricQuality: "Low"
DepthOfField: "false"
MotionBlur: "false"`,
      fpsTips: [
        'Set RendererWorkerCount to match your physical CPU core count (not threads).',
        'Set Spot Cache to Ultra to preload shadow maps into VRAM and help reduce hitching.',
        'Always use Nvidia Reflex On + Boost to lower GPU frame queue latency.',
      ],
    },
    recommendedGear: ['iem-truthear-zero', 'ctrl-vader-4', 'grip-kontrolfreek'],
  },
  {
    id: 'cs2',
    title: 'Counter-Strike 2',
    shortName: 'CS 2',
    genre: 'Tactical Shooter',
    engine: 'Source 2 Engine',
    summary: 'Footstep-focused EQ, eDPI starting points and a commented autoexec.cfg.',
    evidence: {
      // 'untested' | 'measured' | 'blind-tested'. See docs/trust-plan.md (Phase 2) before changing.
      status: 'untested',
      gamePatch: null,
      testedOn: null,
      tester: null,
      headphones: [],
      results: null,
      changelog: [],
    },
    audioProfile: {
      profileName: 'Footstep & Bomb Beep Isolation',
      targetMix: 'Crisp Footsteps & Scope Scuff',
      description: 'Maximizes high-mid frequency response to hear bomb plant/defuse clicks and wood/metal footsteps across the map.',
      bands: [
        { freq: '32Hz', gain: -6, type: 'Cut' },
        { freq: '64Hz', gain: -3, type: 'Cut' },
        { freq: '125Hz', gain: 2, type: 'Flat' },
        { freq: '250Hz', gain: -3, type: 'Cut' },
        { freq: '500Hz', gain: 0, type: 'Flat' },
        { freq: '1kHz', gain: 2, type: 'Boost' },
        { freq: '2.5kHz', gain: 6, type: 'Peak' },
        { freq: '4kHz', gain: 7, type: 'Peak' },
        { freq: '8kHz', gain: -3, type: 'Cut' },
        { freq: '16kHz', gain: 0, type: 'Flat' },
      ],
    },
    controllerProfile: {
      profileName: 'Mouse eDPI & Raw Input Standards',
      curveType: '1:1 raw mouse input (acceleration off)',
      leftStickDeadzoneMin: 'eDPI: 720 - 960 (400 DPI x 2.0 or 800 DPI x 1.0)',
      rightStickDeadzoneMin: 'Polling Rate: 1000Hz - 4000Hz',
      stickDeadzoneMax: 'Windows Sens: 6/11 (Raw Input ON)',
      leftTriggerDeadzone: 'Mouse Acceleration: OFF (m_customaccel 0)',
      rightTriggerDeadzone: 'Zoom Sensitivity: 1.00',
      horizontalSens: 'Pro Consensus: 800 eDPI (ZywOo, s1mple, m0NESY)',
      verticalSens: 'Crosshair: Small Green Gap Static',
      aimAssistType: 'N/A (Pure Raw Physics)',
      ds4xmlSnippet: '',
    },
    configProfile: {
      fileName: 'autoexec.cfg',
      targetPath: 'game/csgo/cfg/autoexec.cfg',
      fileContent: `// Dangling Dice Gaming Lab™ — CS2 Competitive Autoexec
fps_max "400"
rate "786432"
cl_interp "0"
cl_interp_ratio "1"

// Fast Q Knife Quickswitch
alias +knife "slot3"
alias -knife "lastinv"
bind "q" "+knife"

// Jump Throw Bind
alias "+jumpaction" "+jump;"
alias "+throwaction" "-attack; -attack2"
alias "-jumpaction" "-jump"
bind "space" "+jumpaction; +throwaction;"

// Audio Tweaks
volume "0.7"
snd_voipvolume "0.5"
snd_headphone_eq "1"

echo "Dangling Dice CS2 Autoexec Loaded Successfully!"`,
      fpsTips: [
        'Place this file in: steamapps/common/Counter-Strike Global Offensive/game/csgo/cfg/',
        'Add +exec autoexec.cfg to your CS2 Steam launch options.',
      ],
    },
    recommendedGear: ['iem-waner', 'kb-wooting', 'mouse-viper-v3'],
  },
  {
    id: 'apex',
    title: 'Apex Legends',
    shortName: 'Apex',
    genre: 'Battle Royale / Movement',
    engine: 'Modified Source',
    summary: 'EQ that lifts footsteps over ability noise, Linear stick curve settings and a video config.',
    evidence: {
      // 'untested' | 'measured' | 'blind-tested'. See docs/trust-plan.md (Phase 2) before changing.
      status: 'untested',
      gamePatch: null,
      testedOn: null,
      tester: null,
      headphones: [],
      results: null,
      changelog: [],
    },
    audioProfile: {
      profileName: 'Enemy Occlusion & Jetpack Dampener',
      targetMix: 'Studio Headphone',
      description: 'Cuts through intense vertical air drops and loud gun battles to highlight enemy sliding and zipline audio cues.',
      bands: [
        { freq: '32Hz', gain: -4, type: 'Cut' },
        { freq: '64Hz', gain: 1, type: 'Flat' },
        { freq: '125Hz', gain: 5, type: 'Boost' },
        { freq: '250Hz', gain: -3, type: 'Cut' },
        { freq: '500Hz', gain: 0, type: 'Flat' },
        { freq: '1kHz', gain: 2, type: 'Boost' },
        { freq: '2.5kHz', gain: 4, type: 'Boost' },
        { freq: '4kHz', gain: 6, type: 'Peak' },
        { freq: '8kHz', gain: -4, type: 'Cut' },
        { freq: '16kHz', gain: -1, type: 'Cut' },
      ],
    },
    controllerProfile: {
      profileName: 'Linear 4-3 Classic / ALC Precision Tuning',
      curveType: 'Linear (0 Response Curve) or 4-3 Classic',
      leftStickDeadzoneMin: 'None / Small (0% - 2%)',
      rightStickDeadzoneMin: 'Small (2% - 3%)',
      stickDeadzoneMax: 'Look Deadzone: Small',
      leftTriggerDeadzone: '0.00 (Minimal travel)',
      rightTriggerDeadzone: '0.00 (Minimal travel)',
      horizontalSens: '4 (Look Sens)',
      verticalSens: '3 (ADS Sens)',
      aimAssistType: 'Target Compensation: ON',
      ds4xmlSnippet: `<LeftDeadzone>2</LeftDeadzone><RightDeadzone>2</RightDeadzone><Curve>Linear</Curve>`,
    },
    configProfile: {
      fileName: 'videoconfig.txt',
      targetPath: 'Saved Games/Respawn/Apex/local/videoconfig.txt',
      fileContent: `"VideoConfig"
{
  "setting.cl_ragdoll_maxcount" "0"
  "setting.r_lod_switch_scale" "0.60"
  "setting.shadow_enable" "0"
  "setting.shadow_depth_dimen_min" "0"
  "setting.modeldecals_forceDropping" "1"
  "setting.volumetric_lighting" "0"
  "setting.dvs_enable" "0"
  "setting.mat_picmip" "2"
}`,
      fpsTips: [
        'Setting shadow_enable to 0 turns off dynamic shadows to free up GPU headroom.',
        'Lock file to Read-Only so Apex does not overwrite it upon reboot.',
      ],
    },
    recommendedGear: ['iem-truthear-zero', 'ctrl-dualsense-edge', 'grip-kontrolfreek'],
  },
  {
    id: 'valorant',
    title: 'Valorant',
    shortName: 'Valorant',
    genre: 'Tactical Hero Shooter',
    engine: 'Unreal Engine 4',
    summary: 'Footstep and spike-cue EQ with crosshair codes to try.',
    evidence: {
      // 'untested' | 'measured' | 'blind-tested'. See docs/trust-plan.md (Phase 2) before changing.
      status: 'untested',
      gamePatch: null,
      testedOn: null,
      tester: null,
      headphones: [],
      results: null,
      changelog: [],
    },
    audioProfile: {
      profileName: 'Spike Defusal & Directional Audio Isolation',
      targetMix: 'Stereo Uncompressed',
      description: 'Enhances directional sound cues so you can immediately pinpoint footsteps behind walls on Haven and Ascent.',
      bands: [
        { freq: '32Hz', gain: -5, type: 'Cut' },
        { freq: '64Hz', gain: 0, type: 'Flat' },
        { freq: '125Hz', gain: 3, type: 'Boost' },
        { freq: '250Hz', gain: -3, type: 'Cut' },
        { freq: '500Hz', gain: 1, type: 'Flat' },
        { freq: '1kHz', gain: 3, type: 'Boost' },
        { freq: '2.5kHz', gain: 5, type: 'Peak' },
        { freq: '4kHz', gain: 6, type: 'Peak' },
        { freq: '8kHz', gain: -3, type: 'Cut' },
        { freq: '16kHz', gain: 0, type: 'Flat' },
      ],
    },
    controllerProfile: {
      profileName: 'Pro eDPI & Raw Input Buffer',
      curveType: 'Raw Input Buffer: ON',
      leftStickDeadzoneMin: 'eDPI: 200 - 320 (800 DPI x 0.25 - 0.35)',
      rightStickDeadzoneMin: 'Polling Rate: 1000Hz - 8000Hz supported',
      stickDeadzoneMax: 'Enemy Outline: Yellow (Deuteranopia)',
      leftTriggerDeadzone: 'Raw Input Buffer: ON (Reduces input latency)',
      rightTriggerDeadzone: 'Sensitivity: 0.314 @ 800 DPI',
      horizontalSens: 'TenZ eDPI: 246 (800 x 0.308)',
      verticalSens: 'Boaster eDPI: 200 (800 x 0.250)',
      aimAssistType: 'N/A (Competitive PC)',
      ds4xmlSnippet: '',
    },
    configProfile: {
      fileName: 'pro-crosshair-codes.txt',
      targetPath: 'In-Game: Settings > Crosshair > Import Profile Code',
      fileContent: `// Sentinels TenZ Crosshair
0;s;1;P;c;5;h;0;m;1;0t;1;0l;3;0v;2;0o;2;0a;1;1b;0

// Fnatic Boaster Crosshair (Green Dot)
0;s;1;P;c;1;o;1;d;1;0b;0;1b;0

// Paper Rex f0rsakeN Crosshair
0;s;1;P;o;1;0t;1;0l;1;0o;1;0a;1;0f;0;1b;0`,
      fpsTips: [
        'Always turn ON "Raw Input Buffer" in General settings to skip Windows mouse polling queue.',
        'Set Enemy Highlight Color to "Yellow (Deuteranopia)" — proven to have the fastest human reaction time.',
      ],
    },
    recommendedGear: ['iem-waner', 'kb-wooting', 'mouse-viper-v3'],
  },
  {
    id: 'rocket-league',
    title: 'Rocket League',
    shortName: 'Rocket League',
    genre: 'Physics / Sports',
    engine: 'Unreal Engine 3',
    summary: 'Square deadzone settings, aerial sensitivity and a low-latency video config.',
    evidence: {
      // 'untested' | 'measured' | 'blind-tested'. See docs/trust-plan.md (Phase 2) before changing.
      status: 'untested',
      gamePatch: null,
      testedOn: null,
      tester: null,
      headphones: [],
      results: null,
      changelog: [],
    },
    audioProfile: {
      profileName: 'Engine Pitch & Boost Sound Isolation',
      targetMix: 'Balanced Dynamic',
      description: 'Helps players track enemy boost audio queues and car flips when out of camera sight.',
      bands: [
        { freq: '32Hz', gain: -2, type: 'Flat' },
        { freq: '64Hz', gain: 2, type: 'Boost' },
        { freq: '125Hz', gain: 0, type: 'Flat' },
        { freq: '250Hz', gain: -2, type: 'Cut' },
        { freq: '500Hz', gain: 2, type: 'Boost' },
        { freq: '1kHz', gain: 0, type: 'Flat' },
        { freq: '2.5kHz', gain: 4, type: 'Peak' },
        { freq: '4kHz', gain: 3, type: 'Boost' },
        { freq: '8kHz', gain: -2, type: 'Cut' },
        { freq: '16kHz', gain: 0, type: 'Flat' },
      ],
    },
    controllerProfile: {
      profileName: 'Zen / Vatira Pro Controller Deadzones',
      curveType: 'Cross / Square Deadzone Profile',
      leftStickDeadzoneMin: 'Controller Deadzone: 0.05 (5%)',
      rightStickDeadzoneMin: 'Dodge Deadzone: 0.65 - 0.70 (Prevents backflip accidents)',
      stickDeadzoneMax: 'Steering Sensitivity: 1.40',
      leftTriggerDeadzone: 'Aerial Sensitivity: 1.40',
      rightTriggerDeadzone: 'Camera Shake: OFF',
      horizontalSens: 'FOV: 110 (Max)',
      verticalSens: 'Distance: 270 | Height: 100 | Angle: -4.0',
      aimAssistType: 'N/A',
      ds4xmlSnippet: `<SquareStick>true</SquareStick><Deadzone>5</Deadzone>`,
    },
    configProfile: {
      fileName: 'TASystemSettings.ini',
      targetPath: 'Documents/My Games/Rocket League/TAGame/Config/TASystemSettings.ini',
      fileContent: `// Rocket League Pro Low-Latency Physics
DynamicShadows=False
Bloom=False
MotionBlur=False
AmbientOcclusion=False
DepthOfField=False
MaxFPS=240
OneFrameThreadLag=False`,
      fpsTips: [
        'Turn OneFrameThreadLag to False to reduce input buffer delay on fast air dribbles.',
        'Disable Bloom and Ambient Occlusion so ball position against the ceiling is crystal clear.',
      ],
    },
    recommendedGear: ['ctrl-vader-4', 'iem-waner', 'grip-kontrolfreek'],
  },
  {
    id: 'arc-raiders',
    title: 'ARC Raiders',
    shortName: 'ARC Raiders',
    genre: 'PvPvE Extraction Shooter',
    engine: 'Unreal Engine 5 (Lumen & Chaos)',
    summary: 'EQ aimed at ARC machine sounds and footsteps, with a UE5 performance config.',
    evidence: {
      // 'untested' | 'measured' | 'blind-tested'. See docs/trust-plan.md (Phase 2) before changing.
      status: 'untested',
      gamePatch: null,
      testedOn: null,
      tester: null,
      headphones: [],
      results: null,
      changelog: [],
    },
    audioProfile: {
      profileName: 'ARC Servo Whine & Extraction Audio Isolation',
      targetMix: 'Studio Monitor / Balanced Flat',
      description: 'Sub-bass cut dampens orbital drops and drop-pod booms, while boosted 125Hz and 3.5kHz isolate enemy player boots on metal structures and mechanical ARC drone hover frequencies.',
      bands: [
        { freq: '32Hz', gain: -5, type: 'Cut' },
        { freq: '64Hz', gain: -2, type: 'Cut' },
        { freq: '125Hz', gain: 4, type: 'Boost' },
        { freq: '250Hz', gain: -3, type: 'Cut' },
        { freq: '500Hz', gain: 1, type: 'Flat' },
        { freq: '1kHz', gain: 3, type: 'Boost' },
        { freq: '2.5kHz', gain: 5, type: 'Peak' },
        { freq: '3.5kHz', gain: 7, type: 'Peak' },
        { freq: '7.5kHz', gain: -4, type: 'Cut' },
        { freq: '16kHz', gain: -3, type: 'Cut' },
      ],
    },
    controllerProfile: {
      profileName: 'UE5 Smooth-Linear Tracking & Snap Response',
      curveType: 'Linear with Anti-Deadzone Compensation',
      leftStickDeadzoneMin: '0.04 (4% Inner)',
      rightStickDeadzoneMin: '0.02 (2% Micro-Aim for Weakspots)',
      stickDeadzoneMax: '0.98',
      leftTriggerDeadzone: '0.00 (Minimal travel for ADS)',
      rightTriggerDeadzone: '0.00 (Minimal travel for fire)',
      horizontalSens: '5.5 (Fast Tracking for Aerial Drones)',
      verticalSens: '5.0 (High Vertical Recoil Stability)',
      aimAssistType: 'Standard Rotational (Target Weakpoint Pull)',
      ds4xmlSnippet: `<LeftDeadzone>4</LeftDeadzone><RightDeadzone>2</RightDeadzone><SensitivityCurve>Linear</SensitivityCurve><AntiDeadzone>3</AntiDeadzone>`,
    },
    configProfile: {
      fileName: 'GameUserSettings.ini',
      targetPath: '%LOCALAPPDATA%/ArcRaiders/Saved/Config/WindowsClient/GameUserSettings.ini',
      fileContent: `// Dangling Dice Gaming Lab™ — ARC Raiders UE5 Max FPS & Low Latency Config
[ScalabilityGroups]
sg.ResolutionQuality=100.000000
sg.ViewDistanceQuality=3
sg.AntiAliasingQuality=2 // TSR / DLSS Quality
sg.ShadowQuality=1 // Drastic FPS gain while keeping cast shadows
sg.GlobalIlluminationQuality=1 // Disable heavy software Lumen bounce
sg.ReflectionQuality=1
sg.PostProcessQuality=1
sg.TextureQuality=3
sg.EffectsQuality=1
sg.FoliageQuality=1 // Strips non-essential grass clutter to spot prone enemies
sg.ShadingQuality=1

[/Script/ArcRaiders.ArcRaidersSettings]
bEnableMotionBlur=False
bEnableCameraShake=False
bEnableChromaticAberration=False
bEnableNvidiaReflex=True
bNvidiaReflexBoost=True
FieldOfView=105.000000`,
      fpsTips: [
        'Set sg.ShadowQuality=1 and sg.GlobalIlluminationQuality=1 to dramatically improve framerates on Unreal Engine 5 while retaining player drop shadows.',
        'Drop sg.FoliageQuality=1 to strip distracting decorative vegetation and easily spot crawling raiders.',
        'Enable Nvidia Reflex to On + Boost to bypass CPU-bound UE5 drawcall queue latency.',
      ],
    },
    recommendedGear: ['iem-truthear-zero', 'ctrl-vader-4', 'grip-kontrolfreek'],
  },
  {
    id: 'battlefield-6',
    title: 'Battlefield 6 (Next-Gen Tactical Warfare)',
    shortName: 'Battlefield 6',
    genre: 'All-Out Warfare / Large Scale Tactical FPS',
    engine: 'Frostbite Engine 4.0',
    summary: 'Cuts some artillery low end so footsteps and reloads come through. Includes a video config.',
    evidence: {
      // 'untested' | 'measured' | 'blind-tested'. See docs/trust-plan.md (Phase 2) before changing.
      status: 'untested',
      gamePatch: null,
      testedOn: null,
      tester: null,
      headphones: [],
      results: null,
      changelog: [],
    },
    audioProfile: {
      profileName: 'Frostbite Vehicle Rumble Dampener & Soldier Tracking',
      targetMix: '3D Headphones / Wartapes Overhaul',
      description: 'The Frostbite engine creates intense atmospheric bass that drowns out approaching flankers. This profile cuts sub-bass under 80Hz (tank rumbles, mortar reverb, jet flyovers) while boosting 125Hz and 3.4kHz to pinpoint sprint steps, fence cuts, and parachute deployments.',
      bands: [
        { freq: '32Hz', gain: -6, type: 'Cut' },
        { freq: '64Hz', gain: -3, type: 'Cut' },
        { freq: '125Hz', gain: 5, type: 'Boost' },
        { freq: '250Hz', gain: -3, type: 'Cut' },
        { freq: '500Hz', gain: 1, type: 'Flat' },
        { freq: '1kHz', gain: 3, type: 'Boost' },
        { freq: '2.5kHz', gain: 5, type: 'Peak' },
        { freq: '3.4kHz', gain: 7, type: 'Peak' },
        { freq: '8kHz', gain: -5, type: 'Cut' },
        { freq: '16kHz', gain: -3, type: 'Cut' },
      ],
    },
    controllerProfile: {
      profileName: 'Frostbite Uniform Soldier Aiming (USA) Calibration',
      curveType: 'Linear (Uniform Soldier Aiming: 133% Coefficient)',
      leftStickDeadzoneMin: '0.05 (5% Inner)',
      rightStickDeadzoneMin: '0.03 (3% Micro-Aim for Long Range)',
      stickDeadzoneMax: '0.98',
      leftTriggerDeadzone: '0.00 (Minimal travel)',
      rightTriggerDeadzone: '0.00 (Minimal travel)',
      horizontalSens: '48 (Uniform Soldier Aiming: ON)',
      verticalSens: '48 (133% Coefficient for 16:9 Muscle Memory)',
      aimAssistType: 'Snap Zoom: OFF (Avoids Target Switching) | Slowdown: ON (100%)',
      ds4xmlSnippet: `<LeftDeadzone>5</LeftDeadzone><RightDeadzone>3</RightDeadzone><SensitivityCurve>Linear</SensitivityCurve>`,
    },
    configProfile: {
      fileName: 'user.cfg',
      targetPath: 'Battlefield 6 Install Directory / user.cfg',
      fileContent: `// Dangling Dice Gaming Lab™ — Battlefield 6 Frostbite Low Latency & High FPS
Thread.ProcessorCount 8 // Match your physical CPU cores (not hyperthreads)
Thread.MaxProcessorCount 8
Thread.MinFreeProcessorCount 0
Thread.JobThreadPriority 0
RenderDevice.RenderAheadLimit 1 // Reduces input queue delay to absolute minimum
RenderDevice.TripleBufferingEnable 0
RenderDevice.VSyncEnable 0
GstRender.Dx12Enabled 1
GstRender.NvidiaReflex 2 // On + Boost
GstRender.WeaponDOF 0
GstRender.MotionBlur 0.000000
GstRender.MotionBlurEnabled 0
GstRender.ScreenSpaceAO 0
GstRender.UndergrowthQuality 0 // Strips dense grass concealment`,
      fpsTips: [
        'Place this user.cfg file directly into your Battlefield 6 root game installation directory (where the game .exe is located).',
        'Set Thread.ProcessorCount to your physical CPU core count to help reduce CPU stuttering in 64/128-player matches.',
        'Set RenderDevice.RenderAheadLimit 1 to force the GPU to render immediately without queuing frames in a buffer, cutting mouse click-to-fire latency down to minimum.',
        'Set GstRender.UndergrowthQuality 0 to reduce ground grass clutter for clearer sightlines.',
      ],
    },
    recommendedGear: ['iem-truthear-zero', 'ctrl-vader-4', 'kb-wooting'],
  },
  {
    id: 'squad',
    title: 'Squad',
    shortName: 'Squad',
    genre: 'Tactical Milsim / Combined Arms',
    engine: 'Unreal Engine 4.27',
    summary: 'Multi-channel audio setting (MaxChannels=128), volume limiting and Engine.ini notes.',
    evidence: {
      // 'untested' | 'measured' | 'blind-tested'. See docs/trust-plan.md (Phase 2) before changing.
      status: 'untested',
      gamePatch: null,
      testedOn: null,
      tester: null,
      headphones: [],
      results: null,
      changelog: [],
    },
    audioProfile: {
      profileName: 'Distant Vehicle Acoustics & Weapon Crack Balancer',
      targetMix: 'Epic / Low Latency',
      description: 'Squad firefights feature deafening 50-cal and artillery suppression. This EQ curbs low-end vehicle rumblings and suppresses ear-shattering concussions while lifting 125Hz (mud steps) and 3.5kHz (distant rifle snaps and radio squelch).',
      bands: [
        { freq: '32Hz', gain: -6, type: 'Cut' },
        { freq: '64Hz', gain: -3, type: 'Cut' },
        { freq: '125Hz', gain: 5, type: 'Boost' },
        { freq: '250Hz', gain: -3, type: 'Cut' },
        { freq: '500Hz', gain: 2, type: 'Boost' },
        { freq: '1kHz', gain: 3, type: 'Boost' },
        { freq: '2.5kHz', gain: 5, type: 'Peak' },
        { freq: '3.5kHz', gain: 7, type: 'Peak' },
        { freq: '8kHz', gain: -5, type: 'Cut' },
        { freq: '16kHz', gain: -3, type: 'Cut' },
      ],
    },
    controllerProfile: {
      profileName: 'Tactical Milsim Stability Curve',
      curveType: 'Linear with Low Acceleration',
      leftStickDeadzoneMin: '0.05 (5% Movement)',
      rightStickDeadzoneMin: '0.03 (3% Micro-Aim)',
      stickDeadzoneMax: '0.98',
      leftTriggerDeadzone: '0.00 (Minimal travel)',
      rightTriggerDeadzone: '0.00 (Minimal travel)',
      horizontalSens: '0.35 (Long-Range Stability)',
      verticalSens: '0.30',
      aimAssistType: 'None (Simulation Standards)',
      ds4xmlSnippet: `<LeftDeadzone>5</LeftDeadzone><RightDeadzone>3</RightDeadzone><SensitivityCurve>Linear</SensitivityCurve>`,
    },
    configProfile: {
      fileName: 'Engine.ini',
      targetPath: 'AppData/Local/SquadGame/Saved/Config/WindowsNoEditor/Engine.ini',
      fileContent: `// Dangling Dice Gaming Lab™ — Squad Engine.ini Multi-Channel Audio & Visibility
[/Script/Engine.AudioSettings]
bDisableMasterEQ=True
MaxChannels=128 // Expands audio channels from default 32 to 128 so footsteps never drop

[SystemSettings]
r.ViewDistanceScale=1.5 // Maximizes soldier render distance
r.ShadowQuality=0 // Removes dense tree shadows to reveal proned snipers
r.DistanceFieldShadowing=0
r.MotionBlurQuality=0
r.DepthOfFieldQuality=0
r.SceneColorFringeQuality=0
r.BloomQuality=0
r.Tonemapper.GrainQuantization=0
r.EyeAdaptationQuality=0 // Reduces auto-exposure shift when exiting dark bunkers`,
      fpsTips: [
        'Set MaxChannels=128 under [/Script/Engine.AudioSettings] to stop footsteps from disappearing during massive 50v50 artillery bombardments.',
        'Set r.EyeAdaptationQuality=0 to reduce the brightness shift when stepping outside buildings.',
        'Drop r.ShadowQuality=0 to clear dense tree shadows and spot enemies through long foliage lines.',
      ],
    },
    recommendedGear: ['iem-truthear-zero', 'ctrl-vader-4', 'grip-kontrolfreek'],
  },
  {
    id: 'tf2',
    title: 'Team Fortress 2',
    shortName: 'TF 2',
    genre: 'Class-Based Arena Shooter',
    engine: 'Source Engine',
    summary: 'Source audio buffer setting (snd_mixahead), network interp and a commented autoexec.',
    evidence: {
      // 'untested' | 'measured' | 'blind-tested'. See docs/trust-plan.md (Phase 2) before changing.
      status: 'untested',
      gamePatch: null,
      testedOn: null,
      tester: null,
      headphones: [],
      results: null,
      changelog: [],
    },
    audioProfile: {
      profileName: 'Source Engine Spy Uncloak & Footstep Snapper',
      targetMix: 'Headphones Stereo / dsp_enhance_stereo',
      description: 'Source engine spatial audio responds exceptionally to sound pan exponent calibration. This preset boosts 2.5kHz and 4kHz to catch the high-pitched hum of enemy Spies uncloaking and rocket jumper aerial trajectories.',
      bands: [
        { freq: '32Hz', gain: -6, type: 'Cut' },
        { freq: '64Hz', gain: -2, type: 'Cut' },
        { freq: '125Hz', gain: 3, type: 'Boost' },
        { freq: '250Hz', gain: -3, type: 'Cut' },
        { freq: '500Hz', gain: 1, type: 'Flat' },
        { freq: '1kHz', gain: 3, type: 'Boost' },
        { freq: '2.5kHz', gain: 7, type: 'Peak' },
        { freq: '4kHz', gain: 6, type: 'Peak' },
        { freq: '8kHz', gain: -4, type: 'Cut' },
        { freq: '16kHz', gain: 0, type: 'Flat' },
      ],
    },
    controllerProfile: {
      profileName: 'Source Engine eDPI & Raw Input',
      curveType: '1:1 Raw Mouse Input (m_rawinput 1)',
      leftStickDeadzoneMin: 'eDPI: 800 - 1200 (Consensus Pro Range)',
      rightStickDeadzoneMin: 'm_rawinput: 1 (Bypasses Windows Cursor Acceleration)',
      stickDeadzoneMax: 'm_filter: 0 (mouse smoothing off)',
      leftTriggerDeadzone: '0.00 (Minimal travel)',
      rightTriggerDeadzone: '0.00 (Minimal travel)',
      horizontalSens: 'Sensitivity: 2.0 @ 400 DPI (or 1.0 @ 800 DPI)',
      verticalSens: '1:1 Yaw/Pitch Ratio (m_yaw 0.022 / m_pitch 0.022)',
      aimAssistType: 'None (Pure Physics)',
      ds4xmlSnippet: ``,
    },
    configProfile: {
      fileName: 'autoexec.cfg',
      targetPath: 'steamapps/common/Team Fortress 2/tf/cfg/autoexec.cfg',
      fileContent: `// Dangling Dice Gaming Lab™ — Team Fortress 2 Master Competitive Autoexec
// Network Interpolation (Lowest Hitreg Delay on 66-tick servers)
cl_cmdrate 66
cl_updaterate 66
rate 196608
cl_interp 0.030303
cl_interp_ratio 2
cl_smooth 0
cl_smoothtime 0.01

// Low-Latency Source Audio Engine (Zero Sound Lag)
snd_mixahead "0.04" // Lowers audio buffer from default 100ms down to 40ms
snd_headphone_pan_exponent "2.0" // Sharpens left/right separation
snd_spatialize_roundoff "1"
dsp_enhance_stereo "1"
snd_async_fullyloaded "1"

// Null-Cancelling Movement Script (Perfect A-D Counter-Strafing)
alias +mfwd "-back;+forward;alias checkfwd +forward"
alias +mback "-forward;+back;alias checkback +back"
alias +mleft "-moveright;+moveleft;alias checkleft +moveleft"
alias +mright "-moveleft;+moveright;alias checkright +moveright"
alias -mfwd "-forward;checkback;alias checkfwd none"
alias -mback "-back;checkfwd;alias checkback none"
alias -mleft "-moveleft;checkright;alias checkleft none"
alias -mright "-moveright;checkleft;alias checkright none"
alias checkfwd none
alias checkback none
alias checkleft none
alias checkright none
alias none ""
bind w +mfwd
bind s +mback
bind a +mleft
bind d +mright`,
      fpsTips: [
        'Set snd_mixahead 0.04 to cut audio buffer latency down to 40ms so Spy uncloaks and Scout footsteps register instantly.',
        'The included Null-Cancelling script prevents movement locking when pressing A and D at the same time.',
        'Place this file in: steamapps/common/Team Fortress 2/tf/cfg/ and add +exec autoexec.cfg to Steam launch options.',
      ],
    },
    recommendedGear: ['kb-wooting', 'mouse-viper-v3', 'iem-waner'],
  },
  {
    id: 'steam-deck-cyberpunk',
    title: 'Cyberpunk 2077 & Steam Deck / Steam Input',
    shortName: 'Steam Deck .VDF',
    genre: 'Open-World RPG / Valve Data Format (.vdf)',
    engine: 'REDengine / Valve Steam Input API',
    summary: 'Steam Deck .vdf layout with gyro aiming and a trackpad radial menu.',
    evidence: {
      // 'untested' | 'measured' | 'blind-tested'. See docs/trust-plan.md (Phase 2) before changing.
      status: 'untested',
      gamePatch: null,
      testedOn: null,
      tester: null,
      headphones: [],
      results: null,
      changelog: [],
    },
    audioProfile: {
      profileName: 'Cyberpunk Night City Combat & Cyberware Acoustics',
      targetMix: 'Night City Dynamic / 3D Headphone',
      description: 'Isolates approaching Arasaka footsteps and Sandevistan activation chimes from dense ambient city traffic and nightclub sub-bass.',
      bands: [
        { freq: '32Hz', gain: -5, type: 'Cut' },
        { freq: '64Hz', gain: -2, type: 'Cut' },
        { freq: '125Hz', gain: 4, type: 'Boost' },
        { freq: '250Hz', gain: -3, type: 'Cut' },
        { freq: '500Hz', gain: 1, type: 'Flat' },
        { freq: '1kHz', gain: 3, type: 'Boost' },
        { freq: '2.5kHz', gain: 5, type: 'Peak' },
        { freq: '4kHz', gain: 6, type: 'Peak' },
        { freq: '8kHz', gain: -3, type: 'Cut' },
        { freq: '16kHz', gain: -2, type: 'Cut' },
      ],
    },
    controllerProfile: {
      profileName: 'Steam Deck Gyro Aim & Dual-Stage Triggers',
      curveType: 'Linear with Gyro Right-Stick Capacitive Touch',
      leftStickDeadzoneMin: '0.04 (4% Inner Deadzone)',
      rightStickDeadzoneMin: '0.02 (Gyro Activated upon Touching Right Stick)',
      stickDeadzoneMax: '0.98',
      leftTriggerDeadzone: 'Soft-Pull: Aim Down Sight | Full-Pull: Sandevistan Time Dilation',
      rightTriggerDeadzone: 'Hair-Trigger (0.00 Digital Snap)',
      horizontalSens: 'Gyro Sensitivity: 2.4 (Mouse Emulation)',
      verticalSens: 'Gyro Vertical Scale: 1.0',
      aimAssistType: 'Gyro-As-Mouse (Bypasses controller aim-assist for 1:1 precision)',
      ds4xmlSnippet: ``,
    },
    configProfile: {
      fileName: 'controller_cyberpunk_danglingdice.vdf',
      targetPath: 'Steam/controller_base/templates/controller_cyberpunk_danglingdice.vdf',
      fileContent: `"controller_mappings"
{
  "version" "3"
  "game" "Cyberpunk 2077"
  "creator" "Dangling Dice Gaming Lab"
  "title" "Dangling Dice Gyro & Radial Quick-Hack Layout"
  "description" "Steam Deck & Universal Steam Input layout. Enables 1:1 Gyro Aiming on Right-Thumbstick Touch, Left Trackpad 8-Item Radial Wheel, and dual-stage hair triggers."
  
  "group"
  {
    "id" "0"
    "mode" "four_buttons"
    "bindings"
    {
      "button_a" "jump"
      "button_b" "crouch_slide"
      "button_x" "reload_interact"
      "button_y" "switch_weapon"
    }
  }

  "group"
  {
    "id" "1"
    "mode" "gyro"
    "settings"
    {
      "gyro_source" "right_stick_touch" // Activates gyro only when thumb touches the right stick
      "gyro_mode" "mouse" // Emulates raw optical mouse for 1:1 pixel aiming
      "sensitivity" "240"
      "smoothing" "2"
      "gyro_deadzone" "0"
    }
  }

  "group"
  {
    "id" "2"
    "mode" "touch_radial_menu"
    "settings"
    {
      "input_source" "left_trackpad"
      "radial_menu_slots" "8"
      "haptic_intensity" "medium"
    }
  }
}`,
      fpsTips: [
        'Valve Data Format (.vdf) files can be dropped into your Steam controller templates folder: Steam/controller_base/templates/',
        'On the Steam Deck, you can also place it in: /home/deck/.steam/steam/controller_base/templates/',
        'This profile binds Gyro to Mouse mode on Right-Stick touch, giving you sub-pixel sniper precision without losing stick turning.',
      ],
    },
    recommendedGear: ['ctrl-vader-4', 'iem-truthear-zero', 'grip-kontrolfreek'],
  },
  {
    id: 'tarkov',
    title: 'Escape from Tarkov & Arena',
    shortName: 'Tarkov',
    genre: 'Hardcore Extraction Shooter',
    engine: 'Custom Unity Engine',
    summary: 'Trims wind and rain so steps and glass are easier to hear, plus local.ini settings.',
    evidence: {
      // 'untested' | 'measured' | 'blind-tested'. See docs/trust-plan.md (Phase 2) before changing.
      status: 'untested',
      gamePatch: null,
      testedOn: null,
      tester: null,
      headphones: [],
      results: null,
      changelog: [],
    },
    audioProfile: {
      profileName: 'Wind & Rain Floor Tamer + Glass/Wood Isolation',
      targetMix: 'Binaural Audio (Headset Stereo)',
      description: 'Cuts heavy wind howl, generator drones, and unsuppressed gunshot tinnitus while boosting wood creaks, glass crunch, and slow-walk creeping.',
      bands: [
        { freq: '32Hz', gain: -6, type: 'Cut' },
        { freq: '64Hz', gain: -4, type: 'Cut' },
        { freq: '125Hz', gain: -5, type: 'Cut' },
        { freq: '250Hz', gain: -3, type: 'Cut' },
        { freq: '500Hz', gain: 0, type: 'Flat' },
        { freq: '1.2kHz', gain: 2, type: 'Boost' },
        { freq: '2.8kHz', gain: 7, type: 'Peak' },
        { freq: '4.2kHz', gain: 8, type: 'Peak' },
        { freq: '8kHz', gain: -5, type: 'Cut' },
        { freq: '16kHz', gain: -3, type: 'Cut' },
      ],
    },
    controllerProfile: {
      profileName: 'Steam Input Radial Quick-Meds & Precision Gyro',
      curveType: 'Linear (M&K Emulation via Steam Input)',
      leftStickDeadzoneMin: '0.04 (4%)',
      rightStickDeadzoneMin: '0.02 (2% Gyro Assisted)',
      stickDeadzoneMax: '0.98',
      leftTriggerDeadzone: '0.00 (Minimal travel for ADS)',
      rightTriggerDeadzone: '0.00 (Hair Trigger)',
      horizontalSens: 'Mouse 800 DPI / 0.32 In-Game (1:1 Muscle Memory)',
      verticalSens: '0.32 (0.28 Aiming Multiplier)',
      aimAssistType: 'None (the game has no aim assist)',
      ds4xmlSnippet: `<LeftDeadzone>4</LeftDeadzone><RightDeadzone>2</RightDeadzone><SensitivityCurve>Linear</SensitivityCurve>`,
    },
    configProfile: {
      fileName: 'local.ini',
      targetPath: '%appdata%/Battlestate Games/Escape from Tarkov/Settings/local.ini',
      fileContent: `// Dangling Dice Gaming Lab™ — Escape from Tarkov Max FPS & Latency Tweak
{
  "Graphics": {
    "AutoCleanRAM": true,
    "PhysicalCoresOnly": true,
    "MipStreaming": false, // Helps reduce texture load hitching during scope-in
    "TextureQuality": 1,
    "ShadowsQuality": 0,
    "LODBias": 2,
    "OverallVisibility": 1000,
    "AntiAliasing": "TAA_High",
    "NvidiaReflex": "OnAndBoost",
    "HighQualityColor": false,
    "ZBlur": false,
    "ChromAberr": false,
    "Noise": false
  },
  "Sound": {
    "BinauralSound": true, // Essential for 360-degree elevation cues
    "MusicVolume": 0,
    "HideoutVolume": 5
  }
}`,
      fpsTips: [
        'Enable "Physical Cores Only" in EFT settings: Tarkov performs drastically better on physical CPU cores rather than hyperthreaded virtual threads.',
        'Always set Binaural Sound to ON for 3D elevation cues, but turn off Windows Sonic / Dolby surround so sound passes uncolored.',
        'Set Mip Streaming to false unless you have under 6GB VRAM, as texture mip swapping causes severe frame drops during optics scope-in.',
      ],
    },
    recommendedGear: ['iem-truthear-zero', 'kb-wooting', 'mouse-viper-v3'],
  },
  {
    id: 'rust',
    title: 'Rust',
    shortName: 'Rust',
    genre: 'Survival / Base Raiding',
    engine: 'Unity Engine',
    summary: 'Turns down furnace and minicopter drone, helps tell metal from wood footsteps. Includes the gc.buffer fix.',
    evidence: {
      // 'untested' | 'measured' | 'blind-tested'. See docs/trust-plan.md (Phase 2) before changing.
      status: 'untested',
      gamePatch: null,
      testedOn: null,
      tester: null,
      headphones: [],
      results: null,
      changelog: [],
    },
    audioProfile: {
      profileName: 'Airlock Footstep Isolation & Furnace Drone Tamer',
      targetMix: 'Pure Stereo (Hi-Fi)',
      description: 'Reduces furnace hum, diesel quarry rumble, and patrol chopper noise so footsteps near your airlock are easier to hear.',
      bands: [
        { freq: '32Hz', gain: -5, type: 'Cut' },
        { freq: '64Hz', gain: -4, type: 'Cut' },
        { freq: '125Hz', gain: -3, type: 'Cut' },
        { freq: '250Hz', gain: 0, type: 'Flat' },
        { freq: '500Hz', gain: 1, type: 'Flat' },
        { freq: '1.5kHz', gain: 3, type: 'Boost' },
        { freq: '3.2kHz', gain: 7, type: 'Peak' },
        { freq: '4.5kHz', gain: 7, type: 'Peak' },
        { freq: '8kHz', gain: -4, type: 'Cut' },
        { freq: '16kHz', gain: -2, type: 'Cut' },
      ],
    },
    controllerProfile: {
      profileName: 'Linear Recoil Control & Analog Aiming',
      curveType: 'Linear (1:1 Stick Rate)',
      leftStickDeadzoneMin: '0.05 (5%)',
      rightStickDeadzoneMin: '0.03 (3%)',
      stickDeadzoneMax: '0.97',
      leftTriggerDeadzone: '0.00 (no trigger deadzone for ADS)',
      rightTriggerDeadzone: '0.00 (Minimal travel for fire)',
      horizontalSens: '1.0 (Standard) / 0.4 ADS Multiplier',
      verticalSens: '1.0 (Recoil Pulldown Equalized)',
      aimAssistType: 'No Aim Assist on PC Servers',
      ds4xmlSnippet: `<LeftDeadzone>5</LeftDeadzone><RightDeadzone>3</RightDeadzone><SensitivityCurve>Linear</SensitivityCurve>`,
    },
    configProfile: {
      fileName: 'client.cfg',
      targetPath: 'Steam/steamapps/common/Rust/cfg/client.cfg',
      fileContent: `// Dangling Dice Gaming Lab™ — Rust Pro PvP & Anti-Stutter Config
gc.buffer 2048 // Prevents garbage collector memory freezes mid-fight
steps 60 // Maximizes client tick synchronization
audio.game 1.0
audio.voices 1.0
audio.instruments 0.1 // Quiets guitar trolls
graphics.shadowdistance 50
effects.maxgibs 0 // Disables building debris ragdolls for instant sightlines
graphics.branding false
input.holdtime 0.2
input.sensitivity 0.35`,
      fpsTips: [
        'Place "gc.buffer 2048" in your client.cfg or press F1 in-game: this stops Unity from freezing your screen when allocating memory during gunfights.',
        'Set "effects.maxgibs 0" so when walls or doors break, they instantly disappear rather than creating smoking rubble that blocks your bullets.',
        'Use audio.instruments 0.1 so teammates or proximity raiders playing pianos cannot mask stealth footsteps.',
      ],
    },
    recommendedGear: ['iem-truthear-zero', 'kb-wooting', 'mouse-viper-v3'],
  },
  {
    id: 'hunt-showdown',
    title: 'Hunt: Showdown 1896',
    shortName: 'Hunt 1896',
    genre: 'PvPvE Extraction Shooter',
    engine: 'CryEngine 5.11',
    summary: 'Stereo setup and EQ for small cues like twig snaps, traps and water.',
    evidence: {
      // 'untested' | 'measured' | 'blind-tested'. See docs/trust-plan.md (Phase 2) before changing.
      status: 'untested',
      gamePatch: null,
      testedOn: null,
      tester: null,
      headphones: [],
      results: null,
      changelog: [],
    },
    audioProfile: {
      profileName: 'Sound-Trap & Twig Snap Acoustic Isolation',
      targetMix: "Stereo only (CryEngine's built-in binaural audio)",
      description: 'The golden rule for Hunt: NEVER enable virtual surround. This curve cuts environmental swamp drone while magnifying animal sound-traps and pistol hammers.',
      bands: [
        { freq: '32Hz', gain: -6, type: 'Cut' },
        { freq: '64Hz', gain: -3, type: 'Cut' },
        { freq: '125Hz', gain: 1, type: 'Flat' },
        { freq: '250Hz', gain: -2, type: 'Cut' },
        { freq: '500Hz', gain: 0, type: 'Flat' },
        { freq: '1kHz', gain: 2, type: 'Boost' },
        { freq: '2.4kHz', gain: 6, type: 'Peak' },
        { freq: '3.8kHz', gain: 7, type: 'Peak' },
        { freq: '7.5kHz', gain: -4, type: 'Cut' },
        { freq: '16kHz', gain: -2, type: 'Cut' },
      ],
    },
    controllerProfile: {
      profileName: 'Precision Lever-Action Curve & Micro-Adjustment',
      curveType: 'Dual-Stage Exponential with Low Deadzone',
      leftStickDeadzoneMin: '0.05 (5%)',
      rightStickDeadzoneMin: '0.03 (3%)',
      stickDeadzoneMax: '0.98',
      leftTriggerDeadzone: '0.00 (Shoulder Aim)',
      rightTriggerDeadzone: '0.00 (Instant Hammer Release)',
      horizontalSens: 'Default 1.20 / ADS 0.65',
      verticalSens: 'Default 1.00 / ADS 0.55',
      aimAssistType: 'Standard Controller Assist (Tuned for Gunslinger mode)',
      ds4xmlSnippet: `<LeftDeadzone>5</LeftDeadzone><RightDeadzone>3</RightDeadzone><SensitivityCurve>Exponential</SensitivityCurve>`,
    },
    configProfile: {
      fileName: 'attributes.xml',
      targetPath: 'Steam/steamapps/common/Hunt Showdown/user/profiles/default/attributes.xml',
      fileContent: `// Dangling Dice Gaming Lab™ — Hunt: Showdown 1896 Max Competitive Config
<Attributes Version="34">
  <Attr name="AudioOutputMode" value="2"/> <!-- Pure 2-Channel Stereo Output -->
  <Attr name="MotionBlur" value="0"/>
  <Attr name="FieldOfView" value="110"/>
  <Attr name="ResolutionScale" value="100"/>
  <Attr name="ObjectQuality" value="3"/> <!-- High: Keeps sound-traps and crows rendered at distance -->
  <Attr name="TextureQuality" value="2"/>
  <Attr name="LightingQuality" value="1"/>
  <Attr name="ShadowQuality" value="1"/>
  <Attr name="EffectQuality" value="1"/>
  <Attr name="PostProcessQuality" value="1"/>
</Attributes>`,
      fpsTips: [
        'DO NOT lower Object Quality below Medium or High: low object quality stops crows and kennels from rendering at 75m+, causing you to trigger invisible sound traps.',
        'Keep AudioOutputMode strictly on Stereo: CryEngine has its own head-related transfer function (HRTF) calibrated for dual-ear delivery.',
        'Disable Depth of Field and Motion Blur to keep iron sights razor-sharp during fast flicks.',
      ],
    },
    recommendedGear: ['iem-truthear-zero', 'ctrl-vader-4', 'grip-kontrolfreek'],
  },
  {
    id: 'hell-let-loose',
    title: 'Hell Let Loose',
    shortName: 'HLL',
    genre: 'WW2 Tactical MilSim',
    engine: 'Unreal Engine 4',
    summary: 'Tames artillery, lifts trench footsteps, MaxChannels=128 in Engine.ini.',
    evidence: {
      // 'untested' | 'measured' | 'blind-tested'. See docs/trust-plan.md (Phase 2) before changing.
      status: 'untested',
      gamePatch: null,
      testedOn: null,
      tester: null,
      headphones: [],
      results: null,
      changelog: [],
    },
    audioProfile: {
      profileName: 'Artillery Shock Tamer & Trench Step Isolation',
      targetMix: 'Crisp Footsteps & Radio Clarity',
      description: 'Surgically dampens 150mm artillery and bombing run sub-bass explosions so your ears do not fatigue while amplifying enemy trench boots and garrison radios.',
      bands: [
        { freq: '32Hz', gain: -7, type: 'Cut' },
        { freq: '64Hz', gain: -5, type: 'Cut' },
        { freq: '125Hz', gain: -2, type: 'Cut' },
        { freq: '250Hz', gain: 0, type: 'Flat' },
        { freq: '500Hz', gain: 1, type: 'Boost' },
        { freq: '1kHz', gain: 3, type: 'Boost' },
        { freq: '2.2kHz', gain: 6, type: 'Peak' },
        { freq: '3.5kHz', gain: 7, type: 'Peak' },
        { freq: '8kHz', gain: -6, type: 'Cut' },
        { freq: '16kHz', gain: -3, type: 'Cut' },
      ],
    },
    controllerProfile: {
      profileName: 'MilSim Long-Range Stability & Steady Aim',
      curveType: 'Standard / Smooth Linear',
      leftStickDeadzoneMin: '0.06 (6%)',
      rightStickDeadzoneMin: '0.04 (4%)',
      stickDeadzoneMax: '0.96',
      leftTriggerDeadzone: '0.05 (Prevents accidental weapon raise)',
      rightTriggerDeadzone: '0.00 (Instant Single Fire)',
      horizontalSens: '38% (Look) / 22% (ADS Multiplier)',
      verticalSens: '34% (Look) / 20% (ADS Multiplier)',
      aimAssistType: 'Friction Only (No rotational pull in MilSim)',
      ds4xmlSnippet: `<LeftDeadzone>6</LeftDeadzone><RightDeadzone>4</RightDeadzone><SensitivityCurve>Linear</SensitivityCurve>`,
    },
    configProfile: {
      fileName: 'Engine.ini',
      targetPath: '%LOCALAPPDATA%/HLL/Saved/Config/WindowsNoEditor/Engine.ini',
      fileContent: `// Dangling Dice Gaming Lab™ — Hell Let Loose Pro MilSim Audio & Performance
[/script/engine.audiosettings]
bDisableMasterEQ=True
MaxChannels=128 // Prevents voice chat and footstep audio cutouts during massive 50v50 artillery battles

[SystemSettings]
r.DefaultFeature.MotionBlur=0
r.DefaultFeature.Bloom=0
r.DefaultFeature.AntiAliasing=2
r.FoliageDensityScale=0.60
r.ShadowQuality=1
r.ViewDistanceScale=1.4`,
      fpsTips: [
        'Setting MaxChannels=128 in Engine.ini prevents the famous UE4 audio drop bug during heavy 50-player engagements.',
        'Keep ViewDistanceScale at 1.4+ so enemy infantry silhouettes render across hedgerows before they shoot you.',
        'Disable Bloom and Motion Blur to reduce glare when aiming out of dark bunkers.',
      ],
    },
    recommendedGear: ['iem-truthear-zero', 'ctrl-vader-4', 'grip-kontrolfreek'],
  },
  {
    id: 'r6-siege',
    title: "Tom Clancy's Rainbow Six Siege",
    shortName: 'R6 Siege',
    genre: 'Tactical CQC Shooter',
    engine: 'Ubisoft Anvil Engine',
    summary: 'Night Mode setting, EQ for drone and drywall cues, and 1:1 ADS sensitivity.',
    evidence: {
      // 'untested' | 'measured' | 'blind-tested'. See docs/trust-plan.md (Phase 2) before changing.
      status: 'untested',
      gamePatch: null,
      testedOn: null,
      tester: null,
      headphones: [],
      results: null,
      changelog: [],
    },
    audioProfile: {
      profileName: 'Night Mode Sound-Scuff & Defuser Isolation',
      targetMix: 'Night Mode (Dynamic Range Compression)',
      description: 'Pairs perfectly with Siege Night Mode setting: dampens deafening breach charges and grenade booms while pulling quiet crouch-walk footsteps and plant sounds to the front.',
      bands: [
        { freq: '32Hz', gain: -6, type: 'Cut' },
        { freq: '64Hz', gain: -2, type: 'Flat' },
        { freq: '125Hz', gain: 4, type: 'Boost' },
        { freq: '250Hz', gain: -3, type: 'Cut' },
        { freq: '500Hz', gain: 0, type: 'Flat' },
        { freq: '1.5kHz', gain: 4, type: 'Boost' },
        { freq: '3.2kHz', gain: 7, type: 'Peak' },
        { freq: '5kHz', gain: 5, type: 'Peak' },
        { freq: '9kHz', gain: -5, type: 'Cut' },
        { freq: '16kHz', gain: -2, type: 'Cut' },
      ],
    },
    controllerProfile: {
      profileName: 'Updated (Raw Linear) ADS Micro-Adjustment',
      curveType: 'Updated Controller Curve (Pure Linear 1:1)',
      leftStickDeadzoneMin: '0.04 (4%)',
      rightStickDeadzoneMin: '0.03 (3%)',
      stickDeadzoneMax: '0.98',
      leftTriggerDeadzone: '0.00 (Minimal travel for ADS)',
      rightTriggerDeadzone: '0.00 (Hair Trigger)',
      horizontalSens: '55 - 75 (High Turn Speed)',
      verticalSens: '30 - 45 (Recoil Compensation)',
      aimAssistType: 'No Aim Assist in Multiplayer (Raw Crosshair Physics)',
      ds4xmlSnippet: `<LeftDeadzone>4</LeftDeadzone><RightDeadzone>3</RightDeadzone><SensitivityCurve>Linear</SensitivityCurve>`,
    },
    configProfile: {
      fileName: 'GameSettings.ini',
      targetPath: 'Documents/My Games/Rainbow Six - Siege/[Account_UUID]/GameSettings.ini',
      fileContent: `// Dangling Dice Gaming Lab™ — Rainbow Six Siege Pro Settings
[AUDIO]
AudioProfile=1 // 1 = Night Mode (Maximizes quiet sound clarity over explosions)
VoiceChatCaptureMode=1
MuteOnUnfocused=0

[INPUT]
RawInputMouseKeyboard=1
AimAssist=0

[DISPLAY]
VSync=0
FPSLimit=0

[HARDWARE_INFO]
GPUAdapter=0`,
      fpsTips: [
        'Always set AudioProfile=1 (Night Mode) in Siege: Night mode automatically compresses the dynamic range, making distant footsteps just as loud as nearby shotgun blasts.',
        'Enable RawInputMouseKeyboard=1 to bypass Windows desktop pointer scaling for pure sub-millisecond precision.',
        'Never enable VSync as it introduces 2-3 frames of input buffering delay.',
      ],
    },
    recommendedGear: ['iem-truthear-zero', 'ctrl-vader-4', 'grip-kontrolfreek'],
  },
  {
    id: 'dayz',
    title: 'DayZ',
    shortName: 'DayZ',
    genre: 'Hardcore Survival',
    engine: 'Enfusion / Real Virtuality',
    summary: 'Wind noise reduction, bullet-crack direction cues and DayZ.cfg settings.',
    evidence: {
      // 'untested' | 'measured' | 'blind-tested'. See docs/trust-plan.md (Phase 2) before changing.
      status: 'untested',
      gamePatch: null,
      testedOn: null,
      tester: null,
      headphones: [],
      results: null,
      changelog: [],
    },
    audioProfile: {
      profileName: 'Chernarus Wind Dampener & Sniper Crack Isolation',
      targetMix: 'Pure Stereo (Hi-Fi)',
      description: 'Removes the exhausting 100Hz wind drone on coastal and mountainous terrain while highlighting distant sniper shots, infected footsteps, and pine needle rustling.',
      bands: [
        { freq: '32Hz', gain: -6, type: 'Cut' },
        { freq: '64Hz', gain: -4, type: 'Cut' },
        { freq: '125Hz', gain: 1, type: 'Flat' },
        { freq: '250Hz', gain: -3, type: 'Cut' },
        { freq: '500Hz', gain: 0, type: 'Flat' },
        { freq: '1.2kHz', gain: 3, type: 'Boost' },
        { freq: '2.8kHz', gain: 6, type: 'Peak' },
        { freq: '4.8kHz', gain: 8, type: 'Peak' },
        { freq: '8kHz', gain: -4, type: 'Cut' },
        { freq: '16kHz', gain: -3, type: 'Cut' },
      ],
    },
    controllerProfile: {
      profileName: 'DayZ Steam Deck & Controller Layout',
      curveType: 'Standard Linear with ADS Damping',
      leftStickDeadzoneMin: '0.05 (5%)',
      rightStickDeadzoneMin: '0.03 (3%)',
      stickDeadzoneMax: '0.98',
      leftTriggerDeadzone: '0.00 (Raise Weapon)',
      rightTriggerDeadzone: '0.00 (Fire / Heavy Melee)',
      horizontalSens: '0.85 (Smooth Tracking)',
      verticalSens: '0.75 (Consistent Level)',
      aimAssistType: 'No Aim Assist',
      ds4xmlSnippet: `<LeftDeadzone>5</LeftDeadzone><RightDeadzone>3</RightDeadzone><SensitivityCurve>Linear</SensitivityCurve>`,
    },
    configProfile: {
      fileName: 'DayZ.cfg',
      targetPath: 'Documents/DayZ/DayZ.cfg',
      fileContent: `// Dangling Dice Gaming Lab™ — DayZ Max View Distance & Stutter Tweak
language="English";
Windowed=0;
Render_W=1920;
Render_H=1080;
FSAASamples=0;
postFX=0; // Removes blur and depth-of-field masking
shadingQuality=1;
shadowZDistance=40;
viewDistance=2200; // Balances player spotting with high frame rate
preferredObjectViewDistance=1400;`,
      fpsTips: [
        'Set postFX=0 in DayZ.cfg to remove motion blur and peripheral visual darkening when running.',
        'Setting shadowZDistance=40 skips shadow rendering on distant trees to free up frame rate in heavy forests.',
        'Use stereo headphones with flat low-end to identify supersonic bullet cracks (4.8kHz) before the subsonic sound wave reaches you.',
      ],
    },
    recommendedGear: ['iem-truthear-zero', 'kb-wooting', 'mouse-viper-v3'],
  },
  {
    id: 'pubg',
    title: 'PUBG: BATTLEGROUNDS',
    shortName: 'PUBG',
    genre: 'Tactical Battle Royale',
    engine: 'Unreal Engine 4',
    summary: 'Softens red-zone blasts, lifts prone and barefoot steps, plus an Engine.ini limiter.',
    evidence: {
      // 'untested' | 'measured' | 'blind-tested'. See docs/trust-plan.md (Phase 2) before changing.
      status: 'untested',
      gamePatch: null,
      testedOn: null,
      tester: null,
      headphones: [],
      results: null,
      changelog: [],
    },
    audioProfile: {
      profileName: 'Red Zone Blast Tamer & Grass Crawl Isolation',
      targetMix: 'Stereo with Dynamic Range Safety',
      description: 'PUBG has dangerously loud explosions and vehicle audio. This preset protects your hearing during red zones and drive-bys while boosting prone grass movement and scope unpinning.',
      bands: [
        { freq: '32Hz', gain: -8, type: 'Cut' },
        { freq: '64Hz', gain: -6, type: 'Cut' },
        { freq: '125Hz', gain: 3, type: 'Boost' },
        { freq: '250Hz', gain: -3, type: 'Cut' },
        { freq: '500Hz', gain: 0, type: 'Flat' },
        { freq: '1.4kHz', gain: 4, type: 'Boost' },
        { freq: '3.4kHz', gain: 7, type: 'Peak' },
        { freq: '5.5kHz', gain: 5, type: 'Peak' },
        { freq: '8.5kHz', gain: -6, type: 'Cut' },
        { freq: '16kHz', gain: -3, type: 'Cut' },
      ],
    },
    controllerProfile: {
      profileName: 'Type B (Pro ADS) curve, acceleration off',
      curveType: 'Type B Controller Layout (Left Trigger ADS)',
      leftStickDeadzoneMin: '0.05 (5%)',
      rightStickDeadzoneMin: '0.03 (3%)',
      stickDeadzoneMax: '0.98',
      leftTriggerDeadzone: '0.00 (Instant Hold-to-ADS)',
      rightTriggerDeadzone: '0.00 (Hair Trigger)',
      horizontalSens: 'Sensitivity 8 (General) / 5 (1x Optics)',
      verticalSens: 'Vertical Sensitivity Multiplier 1.10 (Recoil Aid)',
      aimAssistType: 'No Aim Assist on PC',
      ds4xmlSnippet: `<LeftDeadzone>5</LeftDeadzone><RightDeadzone>3</RightDeadzone><SensitivityCurve>Linear</SensitivityCurve>`,
    },
    configProfile: {
      fileName: 'GameUserSettings.ini',
      targetPath: '%LOCALAPPDATA%/TslGame/Saved/Config/WindowsNoEditor/GameUserSettings.ini',
      fileContent: `// Dangling Dice Gaming Lab™ — PUBG Pro Competitive Settings
[/Script/TslGame.TslGameUserSettings]
bUseVSync=False
FrameRateLimit=0.000000
ScreenScale=100.000000
sg.ResolutionQuality=100.000000
sg.ViewDistanceQuality=3 // High: Renders enemy parachute drops at distance
sg.AntiAliasingQuality=2 // Medium: Smooths edges without blur
sg.ShadowQuality=0 // Very Low: Spots enemies hiding under trees
sg.PostProcessQuality=0
sg.TextureQuality=2
sg.EffectsQuality=0
sg.FoliageQuality=0 // Very Low: Removes decorative bush density`,
      fpsTips: [
        'Set sg.FoliageQuality=0: this strips non-essential grass and bush meshes, making prone enemies immediately visible.',
        'Set sg.ShadowQuality=0 to lighten dark canopy shadows and improve visibility.',
        'Use a vertical sensitivity multiplier of 1.10 to make pulling down high-recoil guns (Beryl 762, SLR) effortless.',
      ],
    },
    recommendedGear: ['iem-truthear-zero', 'ctrl-vader-4', 'grip-kontrolfreek'],
  },
  {
    id: 'the-finals',
    title: 'THE FINALS',
    shortName: 'THE FINALS',
    genre: 'Destruction Movement Shooter',
    engine: 'Unreal Engine 5 (Chaos Physics)',
    summary: 'Rubble dampening, Light-class footstep cues and a UE5 config.',
    evidence: {
      // 'untested' | 'measured' | 'blind-tested'. See docs/trust-plan.md (Phase 2) before changing.
      status: 'untested',
      gamePatch: null,
      testedOn: null,
      tester: null,
      headphones: [],
      results: null,
      changelog: [],
    },
    audioProfile: {
      profileName: 'Debris Shock Tamer & Light Class Stealth Audio',
      targetMix: 'Enhanced Stereo Footstep Focus',
      description: 'Chaos physics destructions create massive 30-80Hz rubble rumble. This profile cuts structural boom while amplifying Light class cloaking buzz, dash sounds, and defibrillators.',
      bands: [
        { freq: '32Hz', gain: -7, type: 'Cut' },
        { freq: '64Hz', gain: -4, type: 'Cut' },
        { freq: '125Hz', gain: 2, type: 'Boost' },
        { freq: '250Hz', gain: -3, type: 'Cut' },
        { freq: '500Hz', gain: 0, type: 'Flat' },
        { freq: '1.5kHz', gain: 3, type: 'Boost' },
        { freq: '3.2kHz', gain: 7, type: 'Peak' },
        { freq: '4.2kHz', gain: 7, type: 'Peak' },
        { freq: '8kHz', gain: -5, type: 'Cut' },
        { freq: '16kHz', gain: -2, type: 'Cut' },
      ],
    },
    controllerProfile: {
      profileName: 'Linear Hipfire & Rapid Micro-Flick Curve',
      curveType: 'Linear, inner deadzone at 0',
      leftStickDeadzoneMin: '0.03 (3%)',
      rightStickDeadzoneMin: '0.02 (2%)',
      stickDeadzoneMax: '0.99',
      leftTriggerDeadzone: '0.00 (Instant Aim)',
      rightTriggerDeadzone: '0.00 (Hair Trigger)',
      horizontalSens: '350 (Horizontal Look) / 280 (Vertical Look)',
      verticalSens: 'Zoom Sens Multiplier: 55%',
      aimAssistType: 'Crosshair Magnetism & Snap Assist',
      ds4xmlSnippet: `<LeftDeadzone>3</LeftDeadzone><RightDeadzone>2</RightDeadzone><SensitivityCurve>Linear</SensitivityCurve>`,
    },
    configProfile: {
      fileName: 'GameUserSettings.ini',
      targetPath: '%LOCALAPPDATA%/Discovery/Saved/Config/WindowsNoEditor/GameUserSettings.ini',
      fileContent: `// Dangling Dice Gaming Lab™ — THE FINALS Unreal 5 High-FPS Config
[/Script/Discovery.DiscoveryGameUserSettings]
ResolutionQuality=100.000000
GlobalIlluminationQuality=0 // Disables Lumen compute overhead
ShadowQuality=0
PostProcessQuality=0
TextureQuality=2
EffectsQuality=0
FoliageQuality=0
NvidiaReflex=2 // On + Boost for sub-frame latency
RayTracing=0`,
      fpsTips: [
        'Set GlobalIlluminationQuality=0 to turn off software Lumen and improve frame pacing during heavy destruction.',
        'Use Nvidia Reflex On + Boost to prevent frame queues when Chaos destruction physics spike CPU utilization.',
        'Listen for the 3.2kHz peak in our EQ: this gives away the electrical buzz of cloaked Light shotgunners sneaking behind your team.',
      ],
    },
    recommendedGear: ['iem-truthear-zero', 'ctrl-vader-4', 'grip-kontrolfreek'],
  },
  {
    id: 'fortnite',
    title: 'Fortnite: Battle Royale',
    shortName: 'Fortnite',
    genre: 'Battle Royale / Build & Zero Build',
    engine: 'Unreal Engine 5.4 (Nanite/Lumen)',
    summary: 'Build-sound and glider EQ, with a Linear 43% stick curve to try.',
    evidence: {
      // 'untested' | 'measured' | 'blind-tested'. See docs/trust-plan.md (Phase 2) before changing.
      status: 'untested',
      gamePatch: null,
      testedOn: null,
      tester: null,
      headphones: [],
      results: null,
      changelog: [],
    },
    audioProfile: {
      profileName: 'Building Piece Audio & Glider Whoosh Tamer',
      targetMix: 'Visualize Sound Effects + Crisp Stereo',
      description: 'Fortnite audio features loud storm roars and shockwave grenade blasts. This curve clears audio clutter to help you hear wall replacements, edit resets, and enemy glide drops.',
      bands: [
        { freq: '32Hz', gain: -5, type: 'Cut' },
        { freq: '64Hz', gain: -3, type: 'Cut' },
        { freq: '125Hz', gain: 3, type: 'Boost' },
        { freq: '250Hz', gain: -2, type: 'Cut' },
        { freq: '500Hz', gain: 0, type: 'Flat' },
        { freq: '1.5kHz', gain: 4, type: 'Boost' },
        { freq: '3kHz', gain: 7, type: 'Peak' },
        { freq: '4.5kHz', gain: 6, type: 'Peak' },
        { freq: '8.5kHz', gain: -5, type: 'Cut' },
        { freq: '16kHz', gain: -2, type: 'Cut' },
      ],
    },
    controllerProfile: {
      profileName: 'Pro Linear 43% Speed with 5% Deadzones',
      curveType: 'Linear (Consistent Muscle Memory)',
      leftStickDeadzoneMin: '0.05 (5%)',
      rightStickDeadzoneMin: '0.05 (5%)',
      stickDeadzoneMax: '0.99',
      leftTriggerDeadzone: '0.00 (Instant Aim)',
      rightTriggerDeadzone: '0.00 (Hair Trigger)',
      horizontalSens: 'Look Speed: 43% / ADS Speed: 8%',
      verticalSens: 'Look Speed: 43% / ADS Speed: 8%',
      aimAssistType: 'Aim assist strength: 100% (linear pull)',
      ds4xmlSnippet: `<LeftDeadzone>5</LeftDeadzone><RightDeadzone>5</RightDeadzone><SensitivityCurve>Linear</SensitivityCurve>`,
    },
    configProfile: {
      fileName: 'GameUserSettings.ini',
      targetPath: '%LOCALAPPDATA%/FortniteGame/Saved/Config/WindowsClient/GameUserSettings.ini',
      fileContent: `// Dangling Dice Gaming Lab™ — Fortnite Performance Mode Config
[/Script/FortniteGame.FortGameUserSettings]
bShowGrass=False
bMotionBlur=False
bShowFPS=True
RenderingAPI=1 // Performance Mode (D3D11 Low-Memory)
bUseVSync=False
FrameRateLimit=240.000000
sg.ResolutionQuality=100.000000
sg.ViewDistanceQuality=2 // Epic or High for player models
sg.AntiAliasingQuality=0
sg.ShadowQuality=0
sg.PostProcessQuality=0
sg.TextureQuality=1
sg.EffectsQuality=0`,
      fpsTips: [
        'Always turn ON "Visualize Sound Effects" in Fortnite Audio Settings: it gives a 360-degree HUD radar for footsteps and gliders while keeping our EQ active.',
        'Use Performance Mode (RenderingAPI=1) to simplify background rendering and lower GPU frame time.',
        'Linear with a 43% look speed is a common starting point among controller players; adjust from there.',
      ],
    },
    recommendedGear: ['ctrl-dualsense-edge', 'ctrl-vader-4', 'grip-kontrolfreek'],
  },
  {
    id: 'arma-reforger',
    title: 'Arma Reforger',
    shortName: 'Arma Reforger',
    genre: 'Tactical MilSim Sandbox',
    engine: 'Bohemia Enfusion Engine',
    summary: 'Cuts BTR engine drone, keeps bullet cracks and radio clear, plus an Enfusion config.',
    evidence: {
      // 'untested' | 'measured' | 'blind-tested'. See docs/trust-plan.md (Phase 2) before changing.
      status: 'untested',
      gamePatch: null,
      testedOn: null,
      tester: null,
      headphones: [],
      results: null,
      changelog: [],
    },
    audioProfile: {
      profileName: 'Supersonic Crack Pinpointer & Diesel Engine Cut',
      targetMix: 'Tactical Stereo (48kHz Hi-Fi)',
      description: 'Enfusion engine audio models realistic speed-of-sound propagation. This curve silences BTR/LAV engine rumble while isolating supersonic bullet snaps and platoon radio clicks.',
      bands: [
        { freq: '32Hz', gain: -6, type: 'Cut' },
        { freq: '64Hz', gain: -5, type: 'Cut' },
        { freq: '125Hz', gain: 0, type: 'Flat' },
        { freq: '250Hz', gain: -3, type: 'Cut' },
        { freq: '500Hz', gain: 2, type: 'Boost' },
        { freq: '1.2kHz', gain: 4, type: 'Boost' },
        { freq: '2.8kHz', gain: 6, type: 'Peak' },
        { freq: '4.8kHz', gain: 8, type: 'Peak' },
        { freq: '8.5kHz', gain: -5, type: 'Cut' },
        { freq: '16kHz', gain: -3, type: 'Cut' },
      ],
    },
    controllerProfile: {
      profileName: 'Enfusion Steady Aim & Vehicle Analog Steering',
      curveType: 'Linear with High-Center Precision',
      leftStickDeadzoneMin: '0.06 (6%)',
      rightStickDeadzoneMin: '0.04 (4%)',
      stickDeadzoneMax: '0.96',
      leftTriggerDeadzone: '0.02 (Focus View)',
      rightTriggerDeadzone: '0.00 (Hair Trigger Fire)',
      horizontalSens: '32% Sensitivity / ADS 18%',
      verticalSens: '28% Sensitivity / ADS 16%',
      aimAssistType: 'None (the game has no aim assist)',
      ds4xmlSnippet: `<LeftDeadzone>6</LeftDeadzone><RightDeadzone>4</RightDeadzone><SensitivityCurve>Linear</SensitivityCurve>`,
    },
    configProfile: {
      fileName: 'ArmaReforger.json',
      targetPath: 'Documents/My Games/ArmaReforger/profile/ArmaReforger.json',
      fileContent: `// Dangling Dice Gaming Lab™ — Arma Reforger Enfusion Performance Preset
{
  "Audio": {
    "OutputMode": "HeadphonesStereo",
    "SampleRate": 48000,
    "MaxAudioChannels": 128,
    "RadioVolume": 1.0,
    "EnvironmentVolume": 0.85
  },
  "Video": {
    "Resolution": "1920x1080",
    "WindowMode": "Borderless",
    "VSync": false,
    "GrassDistance": 50, // Prevents foliage lag in deep forests
    "VolumetricClouds": "Low",
    "ShadowQuality": "Low",
    "PostProcessQuality": "Low"
  }
}`,
      fpsTips: [
        'Enfusion engine calculates realistic bullet crack propagation: listen for the 4.8kHz crack to know a round flew past your head, then turn toward the dull muzzle thud.',
        'Set GrassDistance to 50 in heavy Everon forest zones to recover 15-20 FPS without losing enemy visibility.',
        'Always set MaxAudioChannels to 128 to ensure proximity radio and vehicle engine audio don’t drop out in 64-player server battles.',
      ],
    },
    recommendedGear: ['iem-truthear-zero', 'ctrl-vader-4', 'grip-kontrolfreek'],
  },
];

export const ACCESSORIES_CATALOG = [
  {
    id: 'headphones-jbl-680nc',
    title: 'JBL Tune 680NC Adaptive Noise Cancelling Headphones',
    category: 'audio',
    categoryLabel: 'Headphones',
    tag: 'Wireless, active noise cancelling',
    price: '$129.95',
    desc: 'Over-ear Bluetooth headphones with adaptive noise cancelling. Good for blocking room noise; Bluetooth adds delay, so use a cable for competitive play.',
    specs: 'Adaptive Noise Cancelling • Up to 70 Hours Battery • Speed Charge (5m = 3h) • Multi-Point Bluetooth 5.3',
    link: '/go/gear-jbl-680nc',
  },
  {
    id: 'iem-truthear-zero',
    title: 'Truthear x Crinacle Zero:RED (Dual Dynamic Driver)',
    category: 'audio',
    categoryLabel: 'In-Ear Monitors (IEMs)',
    tag: 'Wired IEM, two drivers, about $55',
    price: '$54.99',
    desc: 'A popular wired in-ear monitor with a fairly neutral tuning, so EQ changes stay predictable. Bass-heavy out of the box for some listeners; the included adapter reduces bass.',
    specs: 'Dual Dynamic Drivers (10mm + 7.8mm) • 0.78mm 2-Pin Detachable • Includes 10Ω Bass Impedance Adapter',
    link: '/go/gear-truthear-red',
  },
  {
    id: 'iem-waner',
    title: 'Tangzu Wan’er S.G Studio Gaming IEM',
    category: 'audio',
    categoryLabel: 'In-Ear Monitors (IEMs)',
    tag: 'Wired IEM, about $20',
    price: '$19.99',
    desc: 'A cheap, light wired IEM that many people start with. Fit and tips matter more than at higher prices.',
    specs: '10mm Dynamic Driver • Ergonomic Lightweight Shell • Microphone Cable Included',
    link: '/go/gear-tangzu-waner',
  },
  {
    id: 'ctrl-vader-4',
    title: 'Flydigi Vader 4 Pro (Adjustable Stick Tension & Hall Effect)',
    category: 'controllers',
    categoryLabel: 'Pro Controllers',
    tag: 'Hall-effect sticks, adjustable tension',
    price: '$79.99',
    desc: 'Hall-effect sticks use magnets instead of contact sensors, which usually means less drift over time. Four back paddles and adjustable stick tension.',
    specs: 'Mechanical Microswitch Face Buttons • 1000Hz Wireless Dongle • 4 Rear Paddles • Gyroscope & PC Software',
    link: '/go/gear-vader-4-pro',
  },
  {
    id: 'ctrl-dualsense-edge',
    title: 'PlayStation DualSense Edge Wireless Controller',
    category: 'controllers',
    categoryLabel: 'Pro Controllers',
    tag: 'Swappable stick modules',
    price: '$199.99',
    desc: 'Sony’s pro controller: replaceable stick modules, trigger stops and back buttons. Battery life is shorter than the standard DualSense.',
    specs: 'Swappable Stick Modules • 3-Way Trigger Stop Locks • Custom Button Remapping • Braided Locking USB Cable',
    link: '/go/gear-dualsense-edge',
  },
  {
    id: 'grip-kontrolfreek',
    title: 'KontrolFreek FPS Freek Galaxy Thumbstick Risers',
    category: 'controllers',
    categoryLabel: 'Grips & Mod Kits',
    tag: 'Thumbstick extenders',
    price: '$16.99',
    desc: 'Taller sticks give finer control at the cost of slower big turns. Worth trying if you aim at long range; some people never get used to them.',
    specs: 'Compatible with Xbox & PlayStation Sticks • Proprietary Rubber Compound • Laser-Etched Galaxy Grip',
    link: '/go/gear-kontrolfreek-galaxy',
  },
  {
    id: 'kb-wooting',
    title: 'Wooting 60HE+ / DrunkDeer A75 Rapid-Trigger Keyboard',
    category: 'keyboards',
    categoryLabel: 'Rapid-Trigger Keyboards',
    tag: 'Magnetic switches with rapid trigger',
    price: '$129.99',
    desc: 'Magnetic switches can reset as soon as the key starts rising ("rapid trigger"), which helps counter-strafing in CS2 and Valorant.',
    specs: '0.1mm to 4.0mm Adjustable Actuation • Continuous Rapid Trigger • PBT Keycaps • Magnetic Hall-Effect Switches',
    link: '/go/gear-rapid-trigger-kb',
  },
  {
    id: 'mouse-viper-v3',
    title: 'Razer Viper V3 Pro Wireless Gaming Mouse (54 g, 8000 Hz)',
    category: 'mice',
    categoryLabel: 'Precision Mice & Pads',
    tag: 'Light wireless mouse, 54 g',
    price: '$159.99',
    desc: 'A light symmetrical wireless mouse. High polling rates use more CPU and battery; 1000 Hz is fine for most people.',
    specs: '54 g • 8000 Hz wireless polling • Gen-3 optical switches (rated 90M clicks) • rated 95 hr battery',
    link: '/go/gear-viper-v3-pro',
  },
];

export const SOFTWARE_GUIDE = [
  {
    id: 'omnisound-suite',
    name: 'OmniSound',
    category: 'Sound direction overlay and volume limiter',
    price: 'Free · Windows app',
    license: 'Dangling Dice Studios™',
    icon: 'radar',
    badge: 'In-house Windows app',
    downloadUrl: 'https://github.com/jacobyancey-bit/dangling-dice-website/releases/download/v1.0.0-omnisound/OmniSound.exe',
    officialSite: 'https://games.dangling-dice-studios.com/#omniSoundSection',
    version: 'v1.0.0 (Windows 10/11 x64)',
    description: 'Our own Windows app. It shows an overlay that points toward loud sounds (footsteps, gunfire, reloads) and can limit sudden loud noises. It does not replace an EQ.',
    whyNeedIt: 'Useful if you have trouble telling where sounds come from. It only listens to your PC\'s audio output; it does not read or change game files or memory. It is not approved by any anti-cheat vendor, so use it at your own risk in games with kernel anti-cheat.',
    steps: [
      'Download the app from the GitHub release linked above.',
      'There is no installer: run the .exe. Windows SmartScreen will warn you on first run because it is not signed yet.',
      'Pick the playback device your game uses from the dropdown.',
      'Choose an overlay style: circle, compass ribbon, edge arcs or dots.',
      'Turn on <strong>Hearing protection</strong> if you want sudden loud sounds turned down.',
    ],
    troubleshooting: [
      'The overlay only shows on top of games running in borderless windowed mode, and clicks pass through it.',
      'Direction works best when the game outputs 5.1/7.1 surround; stereo works but front and back are harder to separate.',
    ],
  },
  {
    id: 'equalizer-apo',
    name: 'Equalizer APO',
    category: 'Audio Core DSP Engine',
    price: 'Free, open source',
    license: 'GPLv2',
    icon: 'sliders-horizontal',
    badge: 'Required Core Engine',
    downloadUrl: 'https://sourceforge.net/projects/equalizerapo/',
    officialSite: 'https://equalizerapo.com/',
    version: 'v1.3.2+ (64-bit Windows)',
    description: 'A free system-wide equalizer for Windows. It adds very little delay or CPU load.',
    whyNeedIt: 'Windows default audio drivers do not allow precise parametric frequency boosts. Equalizer APO hooks into your playback device so footstep frequency spikes work in all games, Discord, and media.',
    steps: [
      'Download and run the official Equalizer APO 64-bit installer.',
      'During installation, the <strong>Configurator</strong> dialog will appear. Go to the <strong>Playback devices</strong> tab.',
      'Check the checkbox next to your active primary audio device (e.g. <em>Headphones</em>, <em>Realtek Audio</em>, or your USB DAC). Do NOT select non-active devices.',
      'Click <strong>OK</strong> and allow the installer to complete.',
      '<strong>Crucial Step:</strong> Reboot your PC. The Windows audio filter driver hook requires a restart to activate.',
    ],
    troubleshooting: [
      'If audio stops working or no changes occur after reboot: open <code>C:\\Program Files\\EqualizerAPO\\Configurator.exe</code>, select your device, click <strong>Troubleshooting options</strong>, switch install mode to <strong>Install as LFX/GFX</strong> or <strong>SFX/EFX</strong>, and click OK.',
      'Make sure Windows Audio Enhancements / Spatial sound is not conflicting.',
    ],
  },
  {
    id: 'peace-gui',
    name: 'Peace Equalizer (GUI for Equalizer APO)',
    category: 'Graphical EQ & Preset Manager',
    price: 'Free',
    license: 'Freeware',
    icon: 'sliders-vertical',
    badge: 'Essential GUI Overlay',
    downloadUrl: 'https://sourceforge.net/projects/peace-equalizer-apo-extension/',
    officialSite: 'https://sourceforge.net/projects/peace-equalizer-apo-extension/',
    version: 'v1.6.6+ (Windows 10/11)',
    description: 'The graphical interface and preset loader for Equalizer APO. Adds 10 to 31 parametric sliders, dynamic visual meters, hotkeys, and 1-click import for our downloadable .peace config files.',
    whyNeedIt: 'Equalizer APO alone only edits a text file (`config.txt`). Peace gives you a clean visual dashboard, real-time gain sliders, and allows 1-click loading of any game profile downloaded from this hub.',
    steps: [
      'Make sure Equalizer APO is installed first and your PC has been rebooted.',
      'Download and run <strong>PeaceSetup.exe</strong> from SourceForge.',
      'Click <strong>Install</strong>. When prompted, select <strong>"Start with Peace"</strong> (choose the standard or full interface).',
      '<strong>How to load our game presets:</strong> Download any <code>.peace</code> file on this site (e.g. Warzone, ARC Raiders, CS2). In Peace GUI, click the <strong>Import</strong> button at the bottom right, select the downloaded file, and click <strong>Done</strong>.',
      'The 10 frequency bands will immediately populate. Click <strong>Save</strong> to save it in your Peace preset tray.',
    ],
    troubleshooting: [
      'Verify the top-left ON/OFF switch in Peace is set to green (ON).',
      'Test the Pre-amplifying slider: dragging it down should noticeably lower overall volume immediately. If not, follow Equalizer APO troubleshooting.',
    ],
  },
  {
    id: 'steelseries-sonar',
    name: 'SteelSeries Sonar Audio Suite',
    category: 'All-in-One Headset Audio Suite',
    price: 'Free',
    license: 'Freeware',
    icon: 'headphones',
    badge: 'Plug-and-play alternative',
    downloadUrl: 'https://steelseries.com/gg/sonar',
    officialSite: 'https://steelseries.com/gg/sonar',
    version: 'Latest SteelSeries GG',
    description: 'An all-in-one virtual audio mixer with parametric EQ, directional spatial audio, and AI noise suppression that works on any headset brand (not just SteelSeries).',
    whyNeedIt: 'If you use a USB gaming headset and prefer not to modify Windows system driver hooks with Equalizer APO, Sonar gives you a clean parametric equalizer with Q-factor control.',
    steps: [
      'Download and install <strong>SteelSeries GG</strong> from the official website.',
      'Open SteelSeries GG and navigate to the <strong>Sonar</strong> tab in the left sidebar.',
      'In Sonar Settings, map your <strong>Game</strong> and <strong>Chat</strong> output channels to your headphones.',
      'Click the <strong>Game</strong> channel tab and locate the <strong>Parametric EQ</strong> module.',
      'Click the <strong>Copy Sonar Values</strong> button on any game on this page, then input the frequency (Hz), gain (dB), and Q values into Sonar.',
      'Set Windows default playback device to <code>SteelSeries Sonar - Gaming</code>.',
    ],
    troubleshooting: [
      'If you hear echo or delay, disable Windows Sonic or Dolby Atmos in Windows Sound Settings, as Sonar handles spatial virtualisation natively.',
    ],
  },
  {
    id: 'ds4windows',
    name: 'DS4Windows & Steam Input',
    category: 'Controller Overclocking & Deadzones',
    price: 'Free, open source',
    license: 'GPLv3',
    icon: 'gamepad-2',
    badge: 'Controller remapper',
    downloadUrl: 'https://github.com/Ryochan7/DS4Windows/releases',
    officialSite: 'https://ds4-windows.com/',
    version: 'v3.3.3+ (x64)',
    description: 'Makes PlayStation and Switch Pro controllers show up as Xbox controllers on PC, with adjustable curves and deadzones.',
    whyNeedIt: 'Lets you set a small inner deadzone to hide mild stick drift and choose a response curve, for games that don\'t offer those settings.',
    steps: [
      'Download <code>DS4Windows_x64.zip</code> from GitHub and extract it to a dedicated folder.',
      'Run <code>DS4Windows.exe</code>. If prompted, complete the 1-click ViGEmBus virtual bus driver installation.',
      'Connect your controller via USB-C or Bluetooth.',
      'Under the <strong>Profiles</strong> tab, click <strong>New</strong>, choose <strong>Game Controller</strong>, and name your profile.',
      'Navigate to <strong>LS (Left Stick)</strong> and <strong>RS (Right Stick)</strong>: set Dead Zone (e.g. 0.02 - 0.04) and set Output Curve to <strong>Dynamic</strong> or <strong>Linear</strong> as indicated in our game guides.',
      'Apply and minimize to system tray.',
    ],
    troubleshooting: [
      'For Steam games you can set the same deadzone and curve in Steam Input instead, without installing a driver.',
    ],
  },
];

export const AUDIO_SETUPS = [
  {
    id: 'analog-35mm',
    title: '3.5mm Analog (Motherboard or Front Case Jack)',
    shortTitle: '3.5mm Analog & IEMs',
    category: 'Analog Jack',
    icon: 'cable',
    badge: 'Works with any EQ',
    examples: 'In-Ear Monitors (Truthear Zero:RED, Tangzu Wan’er), HyperX Cloud II (3.5mm), Audio-Technica, Sennheiser plugged into green 3.5mm jack',
    windowsDeviceName: 'Speakers (Realtek(R) Audio) or High Definition Audio Device',
    configuratorCheck: 'Check "Speakers" or "Headphones" under your Realtek Audio controller in the Playback devices tab.',
    installMode: 'Default (Install as LFX/GFX on Win 10, or SFX/EFX on Win 11)',
    softwareRecommendation: 'Equalizer APO + Peace GUI',
    steps: [
      'Install Equalizer APO -> In Configurator, check your <strong>Realtek Audio / Speakers</strong> device.',
      'Reboot your PC to initialize the Windows kernel filter driver.',
      'Install Peace GUI -> Select <strong>"Start with Peace"</strong>.',
      'Download your game’s <code>.peace</code> file (or <code>.txt</code>) from this page and import it into Peace GUI.',
    ],
    windowsSettings: [
      'Open Windows Sound Settings (<code>mmsys.cpl</code>) -> Right-click Speakers -> Properties.',
      'Go to the <strong>Advanced</strong> tab: Set Default Format to <strong>24-bit, 48000 Hz (Studio Quality)</strong>.',
      'Go to the <strong>Spatial Sound</strong> tab: Turn Spatial sound <strong>OFF</strong> (so Windows doesn\'t add its own virtualization on top of the game\'s).',
      'Go to the <strong>Enhancements</strong> tab: Check <em>"Disable all sound effects"</em> if using Equalizer APO (prevents Realtek equalizer double-filtering).',
    ],
    pitfalls: 'If you plug into the PC case front panel jack and hear buzzing or electrical coil whine when your GPU is under load, plug directly into the green 3.5mm jack on the back of your motherboard instead.',
  },
  {
    id: 'usb-dac',
    title: 'Dedicated USB DAC / Amp / Audio Interface',
    shortTitle: 'USB DAC / Amp / Audio Interface',
    category: 'External USB DAC / Interface',
    icon: 'usb',
    badge: 'External DAC',
    examples: 'Focusrite Scarlett, Schiit Hel / Magni, FiiO K-Series / KA13, Apple USB-C to 3.5mm Dongle, Sound BlasterX G6, EPOS GSX',
    windowsDeviceName: 'Your exact DAC name (e.g. "Focusrite USB Audio", "FiiO Q-Series", "USB Audio DAC", or "Speakers (Realtek USB2.0 Audio)")',
    configuratorCheck: 'Check ONLY the specific name of your USB DAC. Do NOT check onboard Realtek audio.',
    installMode: 'Install as LFX/GFX (for older USB interfaces) or SFX/EFX (for modern USB Audio Class 2.0 DACs)',
    softwareRecommendation: 'Equalizer APO + Peace GUI',
    steps: [
      'Ensure DAC firmware/manufacturer drivers are installed and the DAC is plugged into a motherboard USB 3.0/USB-C port.',
      'Open Equalizer APO Configurator -> Check ONLY your DAC’s name under Playback devices.',
      'Reboot your PC.',
      'Open Peace GUI -> Ensure the <strong>Preamp slider</strong> is set to <strong>-3.0 dB</strong> to avoid overloading high-power DAC amplifiers during explosions.',
    ],
    windowsSettings: [
      'Open Windows Sound Panel (<code>mmsys.cpl</code>) -> Right-click your DAC -> Properties.',
      'Under the <strong>Advanced</strong> tab: Choose <strong>24-bit, 48000 Hz</strong> or <strong>32-bit, 48000 Hz</strong>.',
      'In the <strong>Advanced</strong> tab: Check <em>"Allow applications to take exclusive control of this device"</em> but UNCHECK <em>"Give exclusive mode applications priority"</em> so game audio and Discord mix smoothly.',
      'Turn off any manufacturer "Surround 7.1" or "Scout Mode" DSP switches on the hardware itself.',
    ],
    pitfalls: 'High-end external amplifiers provide significant gain. Boosting 125Hz or 3.5kHz by +7dB without setting <code>Preamp: -3.0 dB</code> can cause digital clipping or DAC protection shutdown during loud artillery fire.',
  },
  {
    id: 'usb-proprietary',
    title: 'USB Gaming Headset with Brand Software (Logitech, Razer, Corsair)',
    shortTitle: 'USB Headset + Software (Logitech/Razer/Corsair)',
    category: 'Proprietary USB Headset',
    icon: 'headphones',
    badge: 'Requires LFX/GFX Driver Switch',
    examples: 'Logitech G Pro X / G733 (G HUB), Razer BlackShark V2 / Kraken (Synapse / THX), Corsair Virtuoso / Void (iCUE)',
    windowsDeviceName: '"Logitech PRO X Gaming Headset", "Razer Audio Controller", or "Corsair USB Gaming Headset"',
    configuratorCheck: 'Check your headset’s specific USB endpoint in Equalizer APO Configurator.',
    installMode: 'REQUIRED: Check "Troubleshooting options" -> Change from SFX/EFX to "Install as LFX/GFX"',
    softwareRecommendation: 'SteelSeries Sonar (No driver conflicts) OR Equalizer APO in LFX/GFX mode',
    steps: [
      '<strong>Why they conflict:</strong> Logitech G HUB, Razer Synapse, and Corsair iCUE install proprietary virtual audio drivers that block Equalizer APO by default.',
      'Open Equalizer APO <code>Configurator.exe</code> -> Click your USB Headset name.',
      'Check the box <strong>"Troubleshooting options"</strong> in the bottom right.',
      'Change the dropdown from <em>SFX/EFX (default)</em> to <strong>Install as LFX/GFX</strong>.',
      'Click OK and reboot your PC.',
      '<strong>In your brand software (G HUB / Synapse):</strong> Turn off "DTS Headphone:X" or "THX Spatial Audio" and set the built-in EQ to Flat 0dB.',
    ],
    windowsSettings: [
      'Disable Windows Sonic for Headphones in Windows Sound Settings.',
      'If you prefer a simpler setup, you can skip Equalizer APO and use <strong>SteelSeries Sonar</strong> or enter our frequency numbers directly into your brand software’s built-in 10-band EQ.',
    ],
    pitfalls: 'If after rebooting you hear robotic stutter or complete silence, re-open Configurator, check Troubleshooting options, switch to "Install as SFX/EFX (experimental)" or use SteelSeries Sonar instead.',
  },
  {
    id: 'wireless-24ghz',
    title: '2.4GHz Wireless Gaming Headset with USB Dongle',
    shortTitle: '2.4GHz Wireless (USB Dongle)',
    category: 'Low-Latency Wireless',
    icon: 'wifi',
    badge: 'USB dongle',
    examples: 'HyperX Cloud II/Alpha Wireless, SteelSeries Arctis Nova Pro Wireless, Audeze Maxwell, Corsair HS80 Wireless',
    windowsDeviceName: '"[Brand] Wireless Gaming Headset" or "Wireless USB Audio Transceiver"',
    configuratorCheck: 'Check your wireless USB dongle name in Equalizer APO Configurator. Do NOT select onboard Realtek audio.',
    installMode: 'Install as LFX/GFX (Win 10) or SFX/EFX (Win 11)',
    softwareRecommendation: 'Equalizer APO + Peace GUI OR SteelSeries Sonar',
    steps: [
      'Plug your 2.4GHz USB wireless dongle directly into a rear motherboard USB port (avoid USB hubs).',
      'Open Equalizer APO Configurator -> Check the wireless headset dongle entry.',
      'Reboot your PC.',
      'Import the <code>.peace</code> or <code>.txt</code> game profile.',
      'Ensure the headset firmware is updated to the latest revision.',
    ],
    windowsSettings: [
      'Open Windows Sound Panel (<code>mmsys.cpl</code>) -> Set default device to your wireless headset.',
      'Under the Properties -> Advanced tab: Set Default Format to <strong>16-bit or 24-bit, 48000 Hz</strong>.',
      'Under Spatial sound: Turn Spatial sound OFF.',
    ],
    pitfalls: 'Do not unplug and replug the wireless USB dongle into a different USB port after installing Equalizer APO; Windows assigns a new device GUID to different ports which requires re-running Configurator.exe.',
  },
  {
    id: 'bluetooth',
    title: 'Bluetooth Headphones / Earbuds (AirPods, Sony, Bose)',
    shortTitle: 'Bluetooth Headphones / AirPods',
    category: 'Bluetooth A2DP Profile',
    icon: 'bluetooth',
    badge: 'Mic Handling Required (Hands-Free Bug)',
    examples: 'Apple AirPods / Pro / Max, Sony WH-1000XM4 / XM5, Bose QuietComfort, Samsung Galaxy Buds',
    windowsDeviceName: 'Two devices appear: "[Model] Stereo" AND "[Model] Hands-Free AG Audio"',
    configuratorCheck: 'Check ONLY the device ending in "Stereo". NEVER check "Hands-Free AG Audio".',
    installMode: 'Install as LFX/GFX',
    softwareRecommendation: 'Equalizer APO + Peace GUI (Stereo Profile only)',
    steps: [
      '<strong>THE CRITICAL BLUETOOTH TRAP:</strong> When Windows uses your Bluetooth headset microphone (in Discord or in-game voice), Bluetooth bandwidth forces audio into <em>8kHz telephone-quality mono</em>, which makes footsteps much harder to hear.',
      'Press <code>Win + R</code>, type <code>mmsys.cpl</code>, and press Enter.',
      'Go to the <strong>Recording</strong> tab -> Right-click <code>[Your Headset] Hands-Free AG Audio</code> and click <strong>DISABLE</strong>. (Use a standalone desk mic or laptop mic instead).',
      'In the <strong>Playback</strong> tab -> Ensure <code>[Your Headset] Stereo</code> is set as the Default Device.',
      'Open Equalizer APO Configurator -> Check ONLY the <code>Stereo</code> entry.',
      'Reboot PC and load your <code>.peace</code> game profile.',
    ],
    windowsSettings: [
      'Open Windows Settings -> Bluetooth & devices -> Devices -> More devices and printer settings.',
      'Double-click your Bluetooth headphones -> Services tab -> UNCHECK <strong>Handsfree Telephony</strong> and click Apply.',
      'This stops Windows from switching your headphones into low-quality call mode.',
    ],
    pitfalls: 'Never select your Bluetooth headphones as your input microphone in Discord or in game voice chat. Always use a dedicated USB microphone or webcam mic to keep your Bluetooth headphones in high-fidelity stereo mode.',
  },
];

