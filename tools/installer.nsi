; Per-user installer, no admin rights. Run from the project folder: makensis tools/installer.nsi
Unicode true
SetCompressor /SOLID lzma
SetCompressorDictSize 64
!include MUI2.nsh
!cd ".."
Name "Duhallow Multipla Rally"
OutFile "dist/DuhallowMultiplaRally-Setup.exe"
RequestExecutionLevel user
InstallDir "$LOCALAPPDATA\Programs\Duhallow Multipla Rally"
!define EXE "$INSTDIR\Duhallow Multipla Rally.exe"
!define KEY "Software\Microsoft\Windows\CurrentVersion\Uninstall\DuhallowMultiplaRally"
!define MUI_FINISHPAGE_RUN "$INSTDIR\Duhallow Multipla Rally.exe"
!insertmacro MUI_PAGE_INSTFILES
!insertmacro MUI_PAGE_FINISH
!insertmacro MUI_UNPAGE_CONFIRM
!insertmacro MUI_UNPAGE_INSTFILES
!insertmacro MUI_LANGUAGE "English"
Section
  ; wait for the running game to close (it can't be written to until then)
  StrCpy $0 0
  check:
  IfFileExists "${EXE}" 0 free
  ClearErrors
  FileOpen $1 "${EXE}" a
  IfErrors busy
  FileClose $1
  Goto free
  busy:
  IntOp $0 $0 + 1
  Sleep 500
  IntCmp $0 60 0 check
  StrCpy $0 0
  MessageBox MB_RETRYCANCEL "Close Duhallow Multipla Rally, then choose Retry." /SD IDCANCEL IDRETRY check
  Abort
  free:
  ; package.json holds the version, so it goes last: a half-finished update is tried again
  SetOutPath "$INSTDIR"
  Delete "$INSTDIR\resources\app\host.cjs"
  Delete "$INSTDIR\resources\app\preload.cjs"
  RMDir /r "$INSTDIR\resources\app\server"
  ClearErrors
  File /r /x package.json "dist/Duhallow Multipla Rally/*"
  SetOutPath "$INSTDIR\resources\app"
  IfErrors 0 +2
  Abort
  File "dist/Duhallow Multipla Rally/resources/app/package.json"
  SetOutPath "$INSTDIR"
  WriteUninstaller "$INSTDIR\Uninstall.exe"
  CreateShortcut "$SMPROGRAMS\Duhallow Multipla Rally.lnk" "$INSTDIR\Duhallow Multipla Rally.exe"
  WriteRegStr HKCU "${KEY}" "DisplayName" "Duhallow Multipla Rally"
  WriteRegStr HKCU "${KEY}" "UninstallString" '"$INSTDIR\Uninstall.exe"'
  WriteRegDWORD HKCU "${KEY}" "NoModify" 1
  WriteRegDWORD HKCU "${KEY}" "NoRepair" 1
SectionEnd
; /S is how the game updates itself: open it again afterwards, updated or not
Function reopen
  IfSilent 0 +3
  IfFileExists "${EXE}" 0 +2
  Exec '"${EXE}" --updated'
FunctionEnd
Function .onInstSuccess
  Call reopen
FunctionEnd
Function .onInstFailed
  Call reopen
FunctionEnd
Section "Uninstall"
  ; the folder is fixed (no folder page), so it only ever holds the game
  RMDir /r "$LOCALAPPDATA\Programs\Duhallow Multipla Rally"
  RMDir /r "$APPDATA\Duhallow Multipla Rally\update"
  RMDir /r "$APPDATA\Duhallow Multipla Rally\tunnel"
  RMDir /r "$APPDATA\Duhallow Multipla Rally\tunnel-ssh"
  Delete "$SMPROGRAMS\Duhallow Multipla Rally.lnk"
  DeleteRegKey HKCU "${KEY}"
SectionEnd
