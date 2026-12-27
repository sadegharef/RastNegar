﻿param(
    [Parameter(Mandatory = $false)]
    [string]$ExePath,

    [Parameter(Mandatory = $false)]
    [string]$AppIconPath,

    [Parameter(Mandatory = $false)]
    [string]$MarkdownIconPath,

    [Parameter(Mandatory = $false)]
    [switch]$Unregister
)

$ErrorActionPreference = 'Stop'

$appName = 'RastNegar'
$appNameFa = 'راست‌نگار'
$appDescFa = 'راست‌نگار — دفترچهٔ مارک‌داون'
$progIdMd = 'RastNegar.Markdown'
$progIdTxt = 'RastNegar.Text'
$mdExtensions = @('.md', '.markdown', '.mkd', '.mdown')
$allExtensions = $mdExtensions + @('.txt')
$capsKey = "HKCU:\Software\$appName\Capabilities"
$regAppsKey = 'HKCU:\Software\RegisteredApplications'
$appExeKey = 'HKCU:\Software\Classes\Applications\rastnegar.exe'

function Update-ShellIcons {
    if (-not ('RastNegar.ShellNative' -as [type])) {
        Add-Type -Namespace 'RastNegar' -Name 'ShellNative' -MemberDefinition @'
[System.Runtime.InteropServices.DllImport("shell32.dll")]
public static extern void SHChangeNotify(int wEventId, uint uFlags, System.IntPtr dwItem1, System.IntPtr dwItem2);
'@
    }
    [RastNegar.ShellNative]::SHChangeNotify(0x08000000, 0, [System.IntPtr]::Zero, [System.IntPtr]::Zero)
}

if ($Unregister) {
    foreach ($ext in $mdExtensions) {
        Remove-ItemProperty -Path "HKCU:\Software\Classes\$ext\OpenWithProgids" -Name $progIdMd -ErrorAction SilentlyContinue
        Remove-ItemProperty -Path "$appExeKey\SupportedTypes" -Name $ext -ErrorAction SilentlyContinue
    }
    Remove-ItemProperty -Path 'HKCU:\Software\Classes\.txt\OpenWithProgids' -Name $progIdTxt -ErrorAction SilentlyContinue
    Remove-ItemProperty -Path "$appExeKey\SupportedTypes" -Name '.txt' -ErrorAction SilentlyContinue
    Remove-ItemProperty -Path $regAppsKey -Name $appName -ErrorAction SilentlyContinue
    Remove-Item -Path "HKCU:\Software\$appName" -Recurse -Force -ErrorAction SilentlyContinue
    Remove-Item -Path "HKCU:\Software\Classes\$progIdMd" -Recurse -Force -ErrorAction SilentlyContinue
    Remove-Item -Path "HKCU:\Software\Classes\$progIdTxt" -Recurse -Force -ErrorAction SilentlyContinue
    Remove-Item -Path $appExeKey -Recurse -Force -ErrorAction SilentlyContinue

    Update-ShellIcons
    Write-Host "Unregistered $appName file associations for current user."
    exit 0
}

if (-not $ExePath) {
    throw 'Please specify -ExePath <path-to-rastnegar.exe> (or pass -Unregister).'
}

$resolvedExe = (Resolve-Path $ExePath).Path
$exeDir = Split-Path -Parent $resolvedExe
$scriptDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$repoBranding = Join-Path (Join-Path (Join-Path $scriptDir '..\..') 'assets') 'branding'

function Resolve-IconPath {
    param([string]$Explicit, [string]$FileName)
    if ($Explicit -and (Test-Path $Explicit)) { return (Resolve-Path $Explicit).Path }
    $besideExe = Join-Path $exeDir $FileName
    if (Test-Path $besideExe) { return (Resolve-Path $besideExe).Path }
    $inBranding = Join-Path $repoBranding $FileName
    if (Test-Path $inBranding) { return (Resolve-Path $inBranding).Path }
    return $null
}

$resolvedAppIcon = Resolve-IconPath -Explicit $AppIconPath -FileName 'rastnegar.ico'
$resolvedMdIcon = Resolve-IconPath -Explicit $MarkdownIconPath -FileName 'markdown-file.ico'

$appIconValue = if ($resolvedAppIcon) { "`"$resolvedAppIcon`",0" } else { "`"$resolvedExe`",0" }
$mdIconValue = if ($resolvedMdIcon) { "`"$resolvedMdIcon`",0" } else { $appIconValue }

# ProgID: Markdown files (distinct MD file icon)
$mdKey = "HKCU:\Software\Classes\$progIdMd"
New-Item -Path "$mdKey\DefaultIcon" -Force | Out-Null
New-Item -Path "$mdKey\shell\open\command" -Force | Out-Null
Set-ItemProperty -Path $mdKey -Name '(Default)' -Value 'فایل مارک‌داون (راست‌نگار)'
Set-ItemProperty -Path $mdKey -Name 'FriendlyTypeName' -Value 'فایل مارک‌داون (راست‌نگار)'
Set-ItemProperty -Path "$mdKey\DefaultIcon" -Name '(Default)' -Value $mdIconValue
Set-ItemProperty -Path "$mdKey\shell\open" -Name '(Default)' -Value 'باز کردن با راست‌نگار'
Set-ItemProperty -Path "$mdKey\shell\open\command" -Name '(Default)' -Value "`"$resolvedExe`" `"%1`""

# ProgID: Plain Text files
$txtKey = "HKCU:\Software\Classes\$progIdTxt"
New-Item -Path "$txtKey\DefaultIcon" -Force | Out-Null
New-Item -Path "$txtKey\shell\open\command" -Force | Out-Null
Set-ItemProperty -Path $txtKey -Name '(Default)' -Value 'فایل متنی (راست‌نگار)'
Set-ItemProperty -Path $txtKey -Name 'FriendlyTypeName' -Value 'فایل متنی (راست‌نگار)'
Set-ItemProperty -Path "$txtKey\DefaultIcon" -Name '(Default)' -Value $appIconValue
Set-ItemProperty -Path "$txtKey\shell\open" -Name '(Default)' -Value 'باز کردن با راست‌نگار'
Set-ItemProperty -Path "$txtKey\shell\open\command" -Name '(Default)' -Value "`"$resolvedExe`" `"%1`""

# Explorer "Open with" Applications entry
New-Item -Path "$appExeKey\DefaultIcon" -Force | Out-Null
New-Item -Path "$appExeKey\shell\open\command" -Force | Out-Null
New-Item -Path "$appExeKey\SupportedTypes" -Force | Out-Null
Set-ItemProperty -Path $appExeKey -Name 'FriendlyAppName' -Value $appNameFa
Set-ItemProperty -Path "$appExeKey\DefaultIcon" -Name '(Default)' -Value $appIconValue
Set-ItemProperty -Path "$appExeKey\shell\open\command" -Name '(Default)' -Value "`"$resolvedExe`" `"%1`""

# Windows Settings -> Default Apps Capabilities
New-Item -Path "$capsKey\FileAssociations" -Force | Out-Null
Set-ItemProperty -Path $capsKey -Name 'ApplicationName' -Value $appNameFa
Set-ItemProperty -Path $capsKey -Name 'ApplicationDescription' -Value $appDescFa
Set-ItemProperty -Path $capsKey -Name 'ApplicationIcon' -Value $appIconValue

foreach ($ext in $mdExtensions) {
    $openWith = "HKCU:\Software\Classes\$ext\OpenWithProgids"
    New-Item -Path $openWith -Force | Out-Null
    New-ItemProperty -Path $openWith -Name $progIdMd -Value ([byte[]]@()) -PropertyType None -Force | Out-Null
    Set-ItemProperty -Path "$capsKey\FileAssociations" -Name $ext -Value $progIdMd
    Set-ItemProperty -Path "$appExeKey\SupportedTypes" -Name $ext -Value ''
}

$openWithTxt = 'HKCU:\Software\Classes\.txt\OpenWithProgids'
New-Item -Path $openWithTxt -Force | Out-Null
New-ItemProperty -Path $openWithTxt -Name $progIdTxt -Value ([byte[]]@()) -PropertyType None -Force | Out-Null
Set-ItemProperty -Path "$capsKey\FileAssociations" -Name '.txt' -Value $progIdTxt
Set-ItemProperty -Path "$appExeKey\SupportedTypes" -Name '.txt' -Value ''

New-Item -Path $regAppsKey -Force | Out-Null
Set-ItemProperty -Path $regAppsKey -Name $appName -Value "Software\$appName\Capabilities"

Update-ShellIcons

Write-Host "Registered $appNameFa ($resolvedExe) for $($allExtensions -join ', ') under current user (no admin needed)."
Write-Host "App icon:      $appIconValue"
Write-Host "Markdown icon: $mdIconValue"
Write-Host "Open Windows Settings -> Apps -> Default apps -> $appNameFa to set as default."
