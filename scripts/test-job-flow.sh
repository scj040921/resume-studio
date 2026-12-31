#!/usr/bin/env bash
# Host JVM and headless WebViews. See docs/DEVELOPMENT.md for prerequisites.
set -euo pipefail
cd "$(dirname "$0")/.."
node --version
java -version
node -e "console.log('Playwright',require('playwright/package.json').version)"
node --check client-android/assets/app.js
node --check tests/android/acceptance.js
node tests/android/JobFlow.Tests.mjs
node tests/android/SyncDialog.Tests.js
node tests/PlatformCapture.Tests/CaptureScript.Tests.js
npm --prefix client-android run build:vendor

mkdir -p artifacts/jobflow
classes=$(mktemp -d artifacts/jobflow/classes-XXXXXXXX)
trap 'rm -rf -- "$classes"' EXIT
# Some Linux images expose jdk.compiler but omit the javac launcher and ct.sym.
compiler=(java -m jdk.compiler/com.sun.tools.javac.Main -encoding UTF-8 -source 21 -target 21 -d "$classes")
"${compiler[@]}" -Xlint:all -Werror backend/src/{main,test}/java/com/resumestudio/*.java
"${compiler[@]}" -cp "$classes" client-android/src/com/resumestudio/{MobileCompat,MobileData,MobileHttp,MobileApi,MobileSync}.java \
    tests/android/{MobileInterop,MobileHttpRetryTests}.java

for test in CompanyJobsTest JobCaptureTest WorkflowTest ScheduleTest OptimizationTest ResumeLayoutTest \
            InterviewStudyTest ResumeImportTest SyncStoreTest ResumeWordBoundsTest TemplateCatalogTest MobileHttpRetryTests; do
    echo "Running $test"
    java -Xmx64m --add-modules jdk.httpserver -cp "$classes" "com.resumestudio.$test"
done
node tests/android/JobFlow.Browser.cjs "$classes"
node tests/android/JobWorkspace.Visual.cjs
