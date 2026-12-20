/* M.A.X. v3.0 — Local Android Device Control Bridge */
(function () {
  "use strict";

  function getPlugin() {
    return window.Capacitor &&
      window.Capacitor.Plugins &&
      window.Capacitor.Plugins.DeviceControl
      ? window.Capacitor.Plugins.DeviceControl
      : null;
  }

  async function tryExecute(rawText) {
    const text = (rawText || "").toLowerCase().trim();
    const plugin = getPlugin();
    if (!plugin) return null; // Website lo unte skip

    // 1. Flashlight / Torch
    if (/(flash\s?light|torch)/.test(text)) {
      const turnOff = /(off|close|stop|aapu|band)/.test(text);
      await plugin.setFlashlight({ on: !turnOff });
      return turnOff ? "Flashlight off chesa bro." : "Flashlight on chesa bro!";
    }

    // 2. Volume Control
    if (/(volume|sound|audio)/.test(text)) {
      if (/(mute|silent|zero)/.test(text)) {
        await plugin.setVolume({ action: "mute" });
        return "Volume mute chesa bro.";
      }
      if (/(max|full|100)/.test(text)) {
        await plugin.setVolume({ action: "max" });
        return "Volume full chesa bro.";
      }
      if (/(down|low|decrease|tagginchu)/.test(text)) {
        await plugin.setVolume({ action: "down" });
        return "Volume taggincha bro.";
      }
      await plugin.setVolume({ action: "up" });
      return "Volume pencha bro.";
    }

    // 3. Screen Brightness
    if (/brightness/.test(text)) {
      const level = /(low|dim|min|tagginchu)/.test(text)
        ? 20
        : /(full|max|high|penchu)/.test(text)
        ? 100
        : 60;
      const res = await plugin.setBrightness({ level });
      if (res && res.needsPermission) {
        return "Okkasari 'Modify system settings' permission ON chey bro, tarvatha brightness control chestha.";
      }
      return `Brightness ${level}% ki set chesa bro.`;
    }

    // 4. Wi-Fi / Bluetooth / Settings
    if (/(wi-?fi|internet)/.test(text) && /(on|off|open|settings|toggle)/.test(text)) {
      await plugin.openPanel({ panel: "wifi" });
      return "Wi-Fi panel open chesa bro.";
    }
    if (/bluetooth/.test(text) && /(on|off|open|settings|toggle)/.test(text)) {
      await plugin.openPanel({ panel: "bluetooth" });
      return "Bluetooth settings open chesa bro.";
    }

    return null; // Not a device command -> send to AI normally
  }

  window.MAX_DEVICE = Object.freeze({ tryExecute });
})();