#!/usr/bin/env bash
# Starts an Android emulator on a GitHub Linux runner, runs the widget tests in light and dark mode and saves the pictures.
# Usage (from the android folder, after assembleDebug assembleDebugAndroidTest): ci/emulator-test.sh <API level> <device>
set -euo pipefail
API="$1"
DEVICE="$2"
SDK="$ANDROID_HOME"
IMAGE="system-images;android-${API};google_apis;x86_64"
PKG=io.github.angs0003.languagesteps
TOOLS="$SDK/cmdline-tools/latest/bin"

yes | "$TOOLS/sdkmanager" --licenses > /dev/null || true
"$TOOLS/sdkmanager" --install "platform-tools" "emulator" "$IMAGE" > /dev/null
# avdmanager and the emulator must use the same folder for virtual devices.
export ANDROID_AVD_HOME="$HOME/.android/avd"
mkdir -p "$ANDROID_AVD_HOME"
echo no | "$TOOLS/avdmanager" create avd --force --name test --package "$IMAGE" --device "$DEVICE"
"$SDK/emulator/emulator" -avd test -no-window -no-audio -no-boot-anim -no-snapshot -gpu swiftshader_indirect > emulator.log 2>&1 &
ADB="$SDK/platform-tools/adb"
trap 'echo "--- last lines of the emulator log"; tail -40 emulator.log' ERR
timeout 300 "$ADB" wait-for-device
timeout 420 bash -c "until [ \"\$($ADB shell getprop sys.boot_completed | tr -d '\r')\" = 1 ]; do sleep 5; done"
"$ADB" shell input keyevent 82

"$ADB" install -r app/build/outputs/apk/debug/app-debug.apk
"$ADB" install -r app/build/outputs/apk/androidTest/debug/app-debug-androidTest.apk

run_tests() { # $1 = light or dark, the rest: extra arguments
  local mode="$1"; shift
  "$ADB" shell am instrument -w -r -e mode "$mode" "$@" "$PKG.test/androidx.test.runner.AndroidJUnitRunner" | tee "instrument-$mode.txt"
  # am instrument ends with code 0 also when a test fails, so read its report.
  grep -q "^OK (" "instrument-$mode.txt"
}

status=0
"$ADB" shell cmd uimode night no
run_tests light || status=1
"$ADB" shell cmd uimode night yes
run_tests dark -e class "$PKG.WidgetTest#pictures" || status=1

mkdir -p screenshots
"$ADB" exec-out run-as "$PKG" tar -C files -cf - screenshots | tar -xf - -C . || status=1
exit $status
