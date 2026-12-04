Option Explicit

Dim profileId, profile, worker, service, processes, process, commandLine, unreadable
If WScript.Arguments.Count <> 1 Then WScript.Quit 2
profileId = WScript.Arguments(0)

Set profile = New RegExp
profile.IgnoreCase = True
profile.Pattern = "(^|\s)--user-data-dir=(""[^""]*[\\/]chrome_" & profileId & """|\S*[\\/]chrome_" & profileId & ")(\s|$)"
Set worker = New RegExp
worker.IgnoreCase = True
worker.Pattern = "(^|\s)--type="

Set service = GetObject("winmgmts:\\.\root\cimv2")
Set processes = service.ExecQuery("SELECT CommandLine FROM Win32_Process WHERE Name='ziniaobrowser.exe'")
unreadable = False
For Each process In processes
  commandLine = process.CommandLine
  If IsNull(commandLine) Or IsEmpty(commandLine) Then
    unreadable = True
  ElseIf Len(Trim(commandLine)) = 0 Then
    unreadable = True
  ElseIf Not worker.Test(commandLine) And profile.Test(commandLine) Then
    WScript.Echo "open"
    WScript.Quit 0
  End If
Next

If unreadable Then
  WScript.Echo "unreadable"
Else
  WScript.Echo "closed"
End If
