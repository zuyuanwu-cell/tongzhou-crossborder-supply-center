Option Explicit

Dim profileId, profile, worker, service, processes, process, commandLine, unreadable, instance
If WScript.Arguments.Count <> 1 Then WScript.Quit 2
profileId = WScript.Arguments(0)

Set profile = New RegExp
profile.IgnoreCase = True
profile.Pattern = "(^|\s)--user-data-dir=(""[^""]*[\\/]chrome_" & profileId & """|\S*[\\/]chrome_" & profileId & ")(\s|$)"
Set worker = New RegExp
worker.IgnoreCase = True
worker.Pattern = "(^|\s)--type="

Set service = GetObject("winmgmts:\\.\root\cimv2")
Set processes = service.ExecQuery("SELECT ProcessId, CreationDate, CommandLine FROM Win32_Process WHERE Name='ziniaobrowser.exe'")
unreadable = False
instance = ""
For Each process In processes
  commandLine = process.CommandLine
  If IsNull(commandLine) Or IsEmpty(commandLine) Then
    unreadable = True
  ElseIf Len(Trim(commandLine)) = 0 Then
    unreadable = True
  ElseIf Not worker.Test(commandLine) And profile.Test(commandLine) Then
    If instance <> "" Or IsNull(process.CreationDate) Then
      WScript.Echo "open"
      WScript.Quit 0
    End If
    instance = "open:" & process.ProcessId & ":" & Left(process.CreationDate, 14)
  End If
Next

If instance <> "" Then
  If unreadable Then
    WScript.Echo "open"
  Else
    WScript.Echo instance
  End If
ElseIf unreadable Then
  WScript.Echo "unreadable"
Else
  WScript.Echo "closed"
End If
