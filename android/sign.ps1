# Signs the Gradle release outputs with the upload key (asks for the keystore password – it is never stored).
#   app-release-bundle.aab  → upload to Google Play
#   app-release-signed.apk  → install directly on a phone to test
$ErrorActionPreference = 'Stop'
$jdk = 'C:\Program Files\Eclipse Adoptium\jdk-17.0.17.10-hotspot'
$tools = 'C:\Users\APTDM\AppData\Local\Android\Sdk\build-tools\36.1.0'
$keystore = 'C:\Users\APTDM\superlab-android-key\superlab-upload.keystore'
Set-Location $PSScriptRoot

Write-Host "`n1/2  APK (for testing on a phone)" -ForegroundColor Cyan
& "$tools\zipalign.exe" -f -p 4 app\build\outputs\apk\release\app-release-unsigned.apk app-release-aligned.apk
if ($LASTEXITCODE) { throw 'zipalign failed' }
& "$tools\apksigner.bat" sign --ks $keystore --ks-key-alias superlab --out app-release-signed.apk app-release-aligned.apk
if ($LASTEXITCODE) { throw 'apksigner failed' }
Remove-Item app-release-aligned.apk

Write-Host "`n2/2  App bundle (for Google Play)" -ForegroundColor Cyan
Copy-Item app\build\outputs\bundle\release\app-release.aab app-release-bundle.aab -Force
& "$jdk\bin\jarsigner.exe" -keystore $keystore app-release-bundle.aab superlab
if ($LASTEXITCODE) { throw 'jarsigner failed' }

Write-Host "`nDone: app-release-bundle.aab + app-release-signed.apk" -ForegroundColor Green
