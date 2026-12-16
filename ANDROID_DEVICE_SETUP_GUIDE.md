# Android device and ADB setup guide

## Current diagnostic findings

- Android SDK is installed under `%LOCALAPPDATA%\Android\Sdk`.
- `ANDROID_HOME` points to that SDK. `ANDROID_SDK_ROOT` is currently empty.
- `platform-tools\adb.exe` exists on `PATH`; installed ADB reports version `1.0.41`, platform-tools build `37.0.1-15733141`.
- In the restricted local command session, ADB reported that its server could not be reached. Starting the server with local-device access succeeded and `adb devices -l` returned an empty device list.
- No Android/ADB device entry was confirmed. A Windows CIM device query was denied, so the OEM USB driver state could not be inspected from this session.

**Result:** The SDK and ADB executable are present. The initial failure was a local ADB server access/startup issue in the restricted command context, and the successful device listing showed no connected/authorized phone. Physical-device verification has not occurred.

## PowerShell setup

Open a normal PowerShell window (not inside a restricted shell), then run:

```powershell
$sdk = Join-Path $env:LOCALAPPDATA 'Android\Sdk'
$env:ANDROID_HOME = $sdk
$env:ANDROID_SDK_ROOT = $sdk
$env:Path = "$sdk\platform-tools;$env:Path"
Test-Path "$sdk\platform-tools\adb.exe"
adb version
adb start-server
adb devices -l
```

Expected results: `Test-Path` is `True`; `adb version` shows the installed ADB; `adb devices -l` lists a device with state `device`. If it says `unauthorized`, unlock the phone and accept the USB debugging/RSA prompt. `offline` means reconnect the cable and restart the phone's USB debugging connection.

If ADB still cannot start, try one elevated PowerShell window, then return to normal PowerShell:

```powershell
adb kill-server
adb start-server
adb devices -l
```

The earlier restricted shell could not communicate with the local ADB server; running `adb start-server` with local device access fixed that daemon startup. Do not repeatedly kill a healthy ADB server if other Android Studio work is using it.

## Phone setup

1. Enable Developer options: Settings → About phone → tap **Build number** seven times; enter the phone unlock code if asked.
2. Open Developer options and enable **USB debugging**.
3. Connect with a known data-capable USB cable, unlock the phone, and select **File transfer** if the USB mode selector appears.
4. Accept the phone’s **Allow USB debugging** prompt for this computer. Keep the phone unlocked during testing.
5. Run `adb devices -l` again and confirm the state is `device` before installing/running a debug build.

## Windows driver checks

If Windows does not detect the phone:

1. Try another data cable and USB port; avoid hubs during initial setup.
2. Open Device Manager and look under **Portable Devices**, **Other devices**, and **Universal Serial Bus devices**. A device with a warning icon may need an OEM driver.
3. Install the correct driver from the phone manufacturer. Google devices can use **Google USB Driver** via Android Studio → SDK Manager → SDK Tools; other devices use their manufacturer's driver. See [Google USB Driver for Windows](https://developer.android.com/studio/run/win-usb) and [Android OEM USB drivers](https://developer.android.com/studio/run/oem-usb).
4. In Device Manager, update the affected device driver using the manufacturer's driver package. Do not select a random driver.
5. Then run:

   ```powershell
   adb kill-server
   adb start-server
   adb devices -l
   ```

Do not proceed until the device appears as `device`, not `unauthorized` or `offline`.

## Evidence required before physical QA

Capture the output of `adb devices -l` showing an authorized device (serial may be redacted in reports). Then run the physical test cases in `PHYSICAL_ANDROID_TEST_CHECKLIST.md`. A successful Kotlin compile is not physical-device verification.
