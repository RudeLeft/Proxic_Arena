# Plays one real game on the live site as two players and records what it
# saw -- PHASE_06 P6-BK. See frontend/e2e/production.spec.ts for what is
# checked.
#
#   powershell -ExecutionPolicy Bypass -File scripts\upkeep\run-production-check.ps1
#
# -HostUser and -GuestUser are the two players' display names, as the live
# site shows them (the test invites and finds the guest, and the shared
# deck, by name). Since spec 0154 a player signs in with an email, so the
# run also needs each player's sign-in email: -HostEmail and -GuestEmail,
# or it asks for them. They go to the test as PROXIC_E2E_EMAIL and
# PROXIC_E2E_EMAIL_2 (frontend/e2e/helpers.ts emailOf), as the test stacks'
# accounts sign in with <name in lower case>@proxic.test; neither email is
# kept in this file or printed.
#
# Asks for the two passwords (typed, not shown) and gives them only to this
# run, through environment variables that are removed again at the end.
# Traces are off, so no password is written to disk. Nothing on the server
# is deleted; the run refuses to start if either player is already in a
# room or a match.
#
# Results: frontend\test-results\production\ (screenshots, report.json).

param(
    [string]$Url = "https://proxic.barnflix.net",
    [string]$HostUser = "RudeLeft",
    [string]$GuestUser = "Pat",
    [string]$HostEmail = "",
    [string]$GuestEmail = ""
)

$ErrorActionPreference = "Stop"
$frontend = Join-Path $PSScriptRoot "..\frontend"

function Read-Secret([string]$prompt) {
    $secure = Read-Host $prompt -AsSecureString
    $bstr = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($secure)
    try { return [Runtime.InteropServices.Marshal]::PtrToStringBSTR($bstr) }
    finally { [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($bstr) }
}

Write-Host "Live-site check against $Url, as $HostUser (host) and $GuestUser (guest)."
if (-not $HostEmail) { $HostEmail = Read-Host "Sign-in email for $HostUser" }
if (-not $GuestEmail) { $GuestEmail = Read-Host "Sign-in email for $GuestUser" }
$env:PROXIC_E2E_PASSWORD = Read-Secret "Password for $HostUser"
$env:PROXIC_E2E_PASSWORD_2 = Read-Secret "Password for $GuestUser"
$env:PROXIC_E2E_URL = $Url
$env:PROXIC_E2E_USER = $HostUser
$env:PROXIC_E2E_USER_2 = $GuestUser
$env:PROXIC_E2E_EMAIL = $HostEmail
$env:PROXIC_E2E_EMAIL_2 = $GuestEmail
$env:PROXIC_E2E_PRODUCTION = "1"

Push-Location $frontend
try {
    npx playwright test e2e/production.spec.ts --trace off --reporter=list
    $code = $LASTEXITCODE
}
finally {
    Pop-Location
    foreach ($name in "PROXIC_E2E_PASSWORD", "PROXIC_E2E_PASSWORD_2", "PROXIC_E2E_URL",
                      "PROXIC_E2E_USER", "PROXIC_E2E_USER_2", "PROXIC_E2E_EMAIL",
                      "PROXIC_E2E_EMAIL_2", "PROXIC_E2E_PRODUCTION") {
        Remove-Item "Env:$name" -ErrorAction SilentlyContinue
    }
}

Write-Host ""
Write-Host "Results: $(Resolve-Path (Join-Path $frontend 'test-results\production'))"
exit $code
