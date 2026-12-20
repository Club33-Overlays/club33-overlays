'use strict';
// Reads Xbox-style controller buttons on Windows through XInput (xinput1_4.dll) via koffi.
// Read-only: it never sends input. Returns null where XInput isn't available.
function loadXInput(platform = process.platform) {
  if (platform !== 'win32') return null;
  try {
    const koffi = require('koffi');
    const lib = koffi.load('xinput1_4.dll');
    const GAMEPAD = koffi.struct('C33_XINPUT_GAMEPAD', {
      wButtons: 'uint16', bLeftTrigger: 'uint8', bRightTrigger: 'uint8',
      sThumbLX: 'int16', sThumbLY: 'int16', sThumbRX: 'int16', sThumbRY: 'int16',
    });
    const STATE = koffi.struct('C33_XINPUT_STATE', { dwPacketNumber: 'uint32', Gamepad: GAMEPAD });
    const XInputGetState = lib.func('uint32 __stdcall XInputGetState(uint32 dwUserIndex, _Out_ C33_XINPUT_STATE *pState)');
    return {
      getButtons(i) {
        const st = {};
        try { return XInputGetState(i, st) === 0 ? st.Gamepad.wButtons : null; } catch { return null; }
      },
    };
  } catch {
    return null;
  }
}
module.exports = { loadXInput };
