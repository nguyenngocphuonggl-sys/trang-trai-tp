' Chạy ngầm watcher tự động sao lưu Turso Cloud (không hiện cửa sổ CMD đen)
Option Explicit
Dim fso, shell, scriptDir, rootDir, pyExe, cmd
Set fso = CreateObject("Scripting.FileSystemObject")
Set shell = CreateObject("WScript.Shell")
scriptDir = fso.GetParentFolderName(WScript.ScriptFullName)
rootDir = fso.GetParentFolderName(scriptDir)
shell.CurrentDirectory = rootDir
pyExe = "pythonw.exe"
cmd = pyExe & " """ & rootDir & "\scripts\auto_backup_watcher.py"" --interval 60 --keep 30"
On Error Resume Next
shell.Run cmd, 0, False
If Err.Number <> 0 Then
    Err.Clear
    cmd = "python.exe """ & rootDir & "\scripts\auto_backup_watcher.py"" --interval 60 --keep 30"
    shell.Run cmd, 0, False
End If
