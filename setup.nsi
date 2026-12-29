Unicode true
!include MUI2.nsh
!include x64.nsh
Name "BoltPreview"
OutFile "build/BoltPreview-Instalador.exe"
RequestExecutionLevel user
InstallDir "$LOCALAPPDATA\Programs\BoltPreview"
SetCompressor /SOLID lzma
ManifestDPIAware true
VIProductVersion 1.8.1.0
VIAddVersionKey /LANG=1033 ProductName "BoltPreview"
VIAddVersionKey /LANG=1033 FileDescription "BoltPreview Setup"
VIAddVersionKey /LANG=1033 FileVersion "1.8.1"
VIAddVersionKey /LANG=1033 LegalCopyright "© 2026 Bruno Silva. For personal and internal use. Sale and external distribution are prohibited."
VIAddVersionKey /LANG=1033 CompanyName "Bruno Silva"
BrandingText "BoltPreview · $(T_BY)"
!define MUI_ICON "src/app.ico"
!define MUI_UNICON "src/app.ico"
!define MUI_COMPONENTSPAGE_NODESC
!define MUI_FINISHPAGE_NOAUTOCLOSE
!define MUI_FINISHPAGE_RUN "$INSTDIR\BoltPreview.exe"
!define MUI_FINISHPAGE_RUN_TEXT "$(T_RUN)"
!insertmacro MUI_PAGE_COMPONENTS
!insertmacro MUI_PAGE_INSTFILES
!insertmacro MUI_PAGE_FINISH
!insertmacro MUI_UNPAGE_CONFIRM
!insertmacro MUI_UNPAGE_INSTFILES
!insertmacro MUI_LANGUAGE "English"
!insertmacro MUI_LANGUAGE "PortugueseBR"
!insertmacro MUI_LANGUAGE "Spanish"
!insertmacro MUI_LANGUAGE "Italian"
!insertmacro MUI_LANGUAGE "German"
!insertmacro MUI_LANGUAGE "SimpChinese"
!insertmacro MUI_LANGUAGE "Japanese"
!insertmacro MUI_LANGUAGE "Korean"
!insertmacro MUI_LANGUAGE "Russian"
!include "i18n/installer.nsh"
!define UN "Software\Microsoft\Windows\CurrentVersion\Uninstall\BoltPreview"
!define RUN "Software\Microsoft\Windows\CurrentVersion\Run"
Section "$(T_REQ)" S1
  SectionIn RO
  IfFileExists "$INSTDIR\BoltPreview.exe" 0 +2
    ExecWait '"$INSTDIR\BoltPreview.exe" --sair'
  ; versões antigas, quando o app tinha outro nome
  StrCpy $R0 "$LOCALAPPDATA\Programs\Espiar"
  IfFileExists "$R0\Desinstalar.exe" 0 semEspiar
    ExecWait '"$R0\Desinstalar.exe" /S _?=$R0'
    Delete "$R0\Desinstalar.exe"
    RMDir "$R0"
  semEspiar:
  StrCpy $R0 "$LOCALAPPDATA\Programs\FastLook"
  IfFileExists "$R0\Desinstalar.exe" 0 semFastLook
    ExecWait '"$R0\Desinstalar.exe" /S _?=$R0'
    Delete "$R0\Desinstalar.exe"
    RMDir "$R0"
  semFastLook:
  SetOutPath "$INSTDIR"
  ${If} ${IsNativeARM64}
    File build/arm64/BoltPreview.exe
    File build/arm64/WebView2Loader.dll
  ${Else}
    File build/x64/BoltPreview.exe
    File build/x64/WebView2Loader.dll
  ${EndIf}
  File build/LICENCAS.txt
  RMDir /r "$INSTDIR\ui"
  SetOutPath "$INSTDIR\ui"
  File /r "stage/ui/*.*"
  SetOutPath "$INSTDIR"
  WriteUninstaller "$INSTDIR\Desinstalar.exe"
  CreateShortcut "$SMPROGRAMS\BoltPreview.lnk" "$INSTDIR\BoltPreview.exe"
  WriteRegStr HKCU "Software\Classes\.boltplugin" "" "BoltPreview.Plugin"
  WriteRegStr HKCU "Software\Classes\BoltPreview.Plugin" "" "BoltPreview plugin"
  WriteRegStr HKCU "Software\Classes\BoltPreview.Plugin\DefaultIcon" "" "$INSTDIR\BoltPreview.exe"
  WriteRegStr HKCU "Software\Classes\BoltPreview.Plugin\shell\open\command" "" '"$INSTDIR\BoltPreview.exe" "%1"'
  WriteRegStr HKCU "${UN}" DisplayName "BoltPreview"
  WriteRegStr HKCU "${UN}" Publisher "Bruno Silva"
  WriteRegStr HKCU "${UN}" DisplayVersion "1.8.1"
  WriteRegStr HKCU "${UN}" DisplayIcon "$INSTDIR\BoltPreview.exe"
  WriteRegStr HKCU "${UN}" UninstallString '"$INSTDIR\Desinstalar.exe"'
  WriteRegDWORD HKCU "${UN}" NoModify 1
  WriteRegDWORD HKCU "${UN}" NoRepair 1
SectionEnd
Section "$(T_AUTO)" S2
  WriteRegStr HKCU "${RUN}" "BoltPreview" '"$INSTDIR\BoltPreview.exe" --silent'
SectionEnd
Section "Uninstall"
  ExecWait '"$INSTDIR\BoltPreview.exe" --sair'
  Delete "$INSTDIR\BoltPreview.exe"
  Delete "$INSTDIR\WebView2Loader.dll"
  Delete "$INSTDIR\LICENCAS.txt"
  Delete "$INSTDIR\Desinstalar.exe"
  RMDir /r "$INSTDIR\ui"
  RMDir "$INSTDIR"
  RMDir /r "$LOCALAPPDATA\BoltPreviewDados"
  Delete "$SMPROGRAMS\BoltPreview.lnk"
  DeleteRegValue HKCU "${RUN}" "BoltPreview"
  RMDir /r "$LOCALAPPDATA\BoltPreview"
  DeleteRegKey HKCU "Software\Classes\.boltplugin"
  DeleteRegKey HKCU "Software\Classes\BoltPreview.Plugin"
  DeleteRegKey HKCU "Software\BoltPreview"
  DeleteRegKey HKCU "${UN}"
SectionEnd
