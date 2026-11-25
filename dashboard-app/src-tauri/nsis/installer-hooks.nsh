!macro NSIS_HOOK_POSTINSTALL
  DetailPrint "Memasang driver USB Serial ESP32 (CP210x & CH340)..."
  IfFileExists "$WINDIR\Sysnative\pnputil.exe" 0 +4
    nsExec::ExecToLog '"$WINDIR\Sysnative\pnputil.exe" /add-driver "$INSTDIR\drivers\silabser\silabser.inf" /install'
    nsExec::ExecToLog '"$WINDIR\Sysnative\pnputil.exe" /add-driver "$INSTDIR\drivers\ch341ser\CH341SER.INF" /install'
    Goto +3
  nsExec::ExecToLog '"$SYSDIR\pnputil.exe" /add-driver "$INSTDIR\drivers\silabser\silabser.inf" /install'
  nsExec::ExecToLog '"$SYSDIR\pnputil.exe" /add-driver "$INSTDIR\drivers\ch341ser\CH341SER.INF" /install'
!macroend
