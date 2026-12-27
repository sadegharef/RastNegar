; RastNegar (راست‌نگار) — Per-User Windows Installer (NSIS 3+)
; Zero admin / zero UAC required. Installs to %LOCALAPPDATA%\Programs\RastNegar
; Registers distinct Markdown (.md) file icon and Windows Default Apps capabilities.
;
; Build from repo root:
;   makensis /DVERSION=3.0.0 packaging\windows\rastnegar.nsi
; Or override input/output paths:
;   makensis /DVERSION=3.0.0 /DEXE_PATH=target\release\rastnegar.exe /DOUT_FILE=dist-pkg\RastNegar-Setup.exe packaging\windows\rastnegar.nsi

Unicode True
RequestExecutionLevel user
SetCompressor /SOLID lzma

!ifndef VERSION
  !define VERSION "3.0.0"
!endif
!ifndef EXE_PATH
  !define EXE_PATH "..\..\target\release\rastnegar.exe"
!endif
!ifndef APP_ICON
  !define APP_ICON "..\..\assets\branding\rastnegar.ico"
!endif
!ifndef MD_ICON
  !define MD_ICON "..\..\assets\branding\markdown-file.ico"
!endif
!ifndef OUT_FILE
  !define OUT_FILE "..\..\dist-pkg\RastNegar-Setup.exe"
!endif

!define APP_NAME "RastNegar"
!define APP_NAME_FA "راست‌نگار"
!define APP_DESC "راست‌نگار — دفترچهٔ مارک‌داون"
!define APP_EXE "rastnegar.exe"
!define PROGID_MD "RastNegar.Markdown"
!define PROGID_TXT "RastNegar.Text"
!define UNINSTALL_KEY "Software\Microsoft\Windows\CurrentVersion\Uninstall\${APP_NAME}"
!define CAPS_KEY "Software\${APP_NAME}\Capabilities"

Name "${APP_NAME_FA}"
OutFile "${OUT_FILE}"
InstallDir "$LOCALAPPDATA\Programs\${APP_NAME}"
InstallDirRegKey HKCU "${UNINSTALL_KEY}" "InstallLocation"
BrandingText "${APP_NAME_FA} ${VERSION}"

VIProductVersion "${VERSION}.0"
VIAddVersionKey "ProductName" "${APP_NAME_FA}"
VIAddVersionKey "FileDescription" "${APP_NAME_FA} Setup"
VIAddVersionKey "FileVersion" "${VERSION}"
VIAddVersionKey "ProductVersion" "${VERSION}"
VIAddVersionKey "CompanyName" "${APP_NAME_FA}"
VIAddVersionKey "LegalCopyright" "RastNegar"

!include "MUI2.nsh"

!define MUI_ICON "${APP_ICON}"
!define MUI_UNICON "${APP_ICON}"
!define MUI_ABORTWARNING
!define MUI_FINISHPAGE_RUN "$INSTDIR\${APP_EXE}"
!define MUI_FINISHPAGE_RUN_TEXT "اجرای ${APP_NAME_FA}"

!insertmacro MUI_PAGE_WELCOME
!insertmacro MUI_PAGE_COMPONENTS
!insertmacro MUI_PAGE_DIRECTORY
!insertmacro MUI_PAGE_INSTFILES
!insertmacro MUI_PAGE_FINISH

!insertmacro MUI_UNPAGE_CONFIRM
!insertmacro MUI_UNPAGE_INSTFILES

!insertmacro MUI_LANGUAGE "English"

; Helper macro: register an extension under OpenWithProgids and Capabilities
!macro RegisterExtension EXT PROGID
  WriteRegNone HKCU "Software\Classes\${EXT}\OpenWithProgids" "${PROGID}"
  WriteRegStr HKCU "${CAPS_KEY}\FileAssociations" "${EXT}" "${PROGID}"
  WriteRegStr HKCU "Software\Classes\Applications\${APP_EXE}\SupportedTypes" "${EXT}" ""
!macroend

; Helper macro: remove our ProgID registration from an extension
!macro UnregisterExtension EXT PROGID
  DeleteRegValue HKCU "Software\Classes\${EXT}\OpenWithProgids" "${PROGID}"
  DeleteRegValue HKCU "Software\Classes\Applications\${APP_EXE}\SupportedTypes" "${EXT}"
!macroend

Section "RastNegar (Required)" SecCore
  SectionIn RO
  SetShellVarContext current
  SetOutPath "$INSTDIR"

  ; Core executable and crisp multi-resolution icons
  File "/oname=${APP_EXE}" "${EXE_PATH}"
  File "/oname=rastnegar.ico" "${APP_ICON}"
  File "/oname=markdown-file.ico" "${MD_ICON}"

  WriteUninstaller "$INSTDIR\Uninstall.exe"

  ; ProgID: Markdown files (distinct blue MD document icon)
  WriteRegStr HKCU "Software\Classes\${PROGID_MD}" "" "فایل مارک‌داون (راست‌نگار)"
  WriteRegStr HKCU "Software\Classes\${PROGID_MD}" "FriendlyTypeName" "فایل مارک‌داون (راست‌نگار)"
  WriteRegStr HKCU "Software\Classes\${PROGID_MD}\DefaultIcon" "" '"$INSTDIR\markdown-file.ico",0'
  WriteRegStr HKCU "Software\Classes\${PROGID_MD}\shell\open" "" "باز کردن با راست‌نگار"
  WriteRegStr HKCU "Software\Classes\${PROGID_MD}\shell\open\command" "" '"$INSTDIR\${APP_EXE}" "%1"'

  ; ProgID: Plain Text files
  WriteRegStr HKCU "Software\Classes\${PROGID_TXT}" "" "فایل متنی (راست‌نگار)"
  WriteRegStr HKCU "Software\Classes\${PROGID_TXT}" "FriendlyTypeName" "فایل متنی (راست‌نگار)"
  WriteRegStr HKCU "Software\Classes\${PROGID_TXT}\DefaultIcon" "" '"$INSTDIR\rastnegar.ico",0'
  WriteRegStr HKCU "Software\Classes\${PROGID_TXT}\shell\open" "" "باز کردن با راست‌نگار"
  WriteRegStr HKCU "Software\Classes\${PROGID_TXT}\shell\open\command" "" '"$INSTDIR\${APP_EXE}" "%1"'

  ; Applications entry for Explorer "Open with"
  WriteRegStr HKCU "Software\Classes\Applications\${APP_EXE}" "FriendlyAppName" "${APP_NAME_FA}"
  WriteRegStr HKCU "Software\Classes\Applications\${APP_EXE}\DefaultIcon" "" '"$INSTDIR\rastnegar.ico",0'
  WriteRegStr HKCU "Software\Classes\Applications\${APP_EXE}\shell\open\command" "" '"$INSTDIR\${APP_EXE}" "%1"'

  ; Windows Default Apps Capabilities & RegisteredApplications
  WriteRegStr HKCU "${CAPS_KEY}" "ApplicationName" "${APP_NAME_FA}"
  WriteRegStr HKCU "${CAPS_KEY}" "ApplicationDescription" "${APP_DESC}"
  WriteRegStr HKCU "${CAPS_KEY}" "ApplicationIcon" '"$INSTDIR\rastnegar.ico",0'

  !insertmacro RegisterExtension ".md" "${PROGID_MD}"
  !insertmacro RegisterExtension ".markdown" "${PROGID_MD}"
  !insertmacro RegisterExtension ".mkd" "${PROGID_MD}"
  !insertmacro RegisterExtension ".mdown" "${PROGID_MD}"
  !insertmacro RegisterExtension ".txt" "${PROGID_TXT}"

  WriteRegStr HKCU "Software\RegisteredApplications" "${APP_NAME}" "${CAPS_KEY}"

  ; Per-user Add/Remove Programs (Settings -> Apps)
  WriteRegStr HKCU "${UNINSTALL_KEY}" "DisplayName" "${APP_NAME_FA} (${APP_NAME})"
  WriteRegStr HKCU "${UNINSTALL_KEY}" "DisplayVersion" "${VERSION}"
  WriteRegStr HKCU "${UNINSTALL_KEY}" "Publisher" "${APP_NAME_FA}"
  WriteRegStr HKCU "${UNINSTALL_KEY}" "InstallLocation" "$INSTDIR"
  WriteRegStr HKCU "${UNINSTALL_KEY}" "DisplayIcon" '"$INSTDIR\rastnegar.ico",0'
  WriteRegStr HKCU "${UNINSTALL_KEY}" "UninstallString" '"$INSTDIR\Uninstall.exe"'
  WriteRegStr HKCU "${UNINSTALL_KEY}" "QuietUninstallString" '"$INSTDIR\Uninstall.exe" /S'
  WriteRegDWORD HKCU "${UNINSTALL_KEY}" "NoModify" 1
  WriteRegDWORD HKCU "${UNINSTALL_KEY}" "NoRepair" 1

  ; Notify Explorer immediately so .md icons and associations refresh
  System::Call 'shell32::SHChangeNotify(i 0x08000000, i 0, p 0, p 0)'
SectionEnd

Section "Start Menu Shortcut" SecStartMenu
  SetShellVarContext current
  CreateShortcut "$SMPROGRAMS\${APP_NAME_FA}.lnk" "$INSTDIR\${APP_EXE}" "" "$INSTDIR\rastnegar.ico" 0 SW_SHOWNORMAL "" "${APP_DESC}"
SectionEnd

Section "Desktop Shortcut" SecDesktop
  SetShellVarContext current
  CreateShortcut "$DESKTOP\${APP_NAME_FA}.lnk" "$INSTDIR\${APP_EXE}" "" "$INSTDIR\rastnegar.ico" 0 SW_SHOWNORMAL "" "${APP_DESC}"
SectionEnd

LangString DESC_SecCore ${LANG_ENGLISH} "Install RastNegar, icons, and Markdown (.md) file type registration (per-user, no admin required)."
LangString DESC_SecStartMenu ${LANG_ENGLISH} "Create a shortcut in the Start Menu."
LangString DESC_SecDesktop ${LANG_ENGLISH} "Create a shortcut on the Desktop."

!insertmacro MUI_FUNCTION_DESCRIPTION_BEGIN
  !insertmacro MUI_DESCRIPTION_TEXT ${SecCore} $(DESC_SecCore)
  !insertmacro MUI_DESCRIPTION_TEXT ${SecStartMenu} $(DESC_SecStartMenu)
  !insertmacro MUI_DESCRIPTION_TEXT ${SecDesktop} $(DESC_SecDesktop)
!insertmacro MUI_FUNCTION_DESCRIPTION_END

Section "Uninstall"
  SetShellVarContext current

  ; Remove shortcuts
  Delete "$SMPROGRAMS\${APP_NAME_FA}.lnk"
  Delete "$DESKTOP\${APP_NAME_FA}.lnk"

  ; Remove file type associations & Default Apps registration
  !insertmacro UnregisterExtension ".md" "${PROGID_MD}"
  !insertmacro UnregisterExtension ".markdown" "${PROGID_MD}"
  !insertmacro UnregisterExtension ".mkd" "${PROGID_MD}"
  !insertmacro UnregisterExtension ".mdown" "${PROGID_MD}"
  !insertmacro UnregisterExtension ".txt" "${PROGID_TXT}"

  DeleteRegValue HKCU "Software\RegisteredApplications" "${APP_NAME}"
  DeleteRegKey HKCU "Software\${APP_NAME}"
  DeleteRegKey HKCU "Software\Classes\${PROGID_MD}"
  DeleteRegKey HKCU "Software\Classes\${PROGID_TXT}"
  DeleteRegKey HKCU "Software\Classes\Applications\${APP_EXE}"
  DeleteRegKey HKCU "${UNINSTALL_KEY}"

  ; Remove installed files
  Delete "$INSTDIR\${APP_EXE}"
  Delete "$INSTDIR\rastnegar.ico"
  Delete "$INSTDIR\markdown-file.ico"
  Delete "$INSTDIR\Uninstall.exe"
  RMDir "$INSTDIR"

  ; Refresh Explorer icon cache
  System::Call 'shell32::SHChangeNotify(i 0x08000000, i 0, p 0, p 0)'
SectionEnd
