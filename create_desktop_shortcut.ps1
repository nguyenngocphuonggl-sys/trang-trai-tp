# Tạo hoặc cập nhật nút tắt (Desktop Shortcut) bằng đường dẫn động ($PSScriptRoot)
$ProjectDir = $PSScriptRoot
$DesktopDir = [Environment]::GetFolderPath("Desktop")
$TempAsciiLnk = Join-Path $DesktopDir "AgriTwin3D_Temp.lnk"
$FinalUnicodeLnk = Join-Path $DesktopDir "Quản Lý Vườn Cà Phê 3D.lnk"
$LaunchScript = Join-Path $ProjectDir "launch_app.ps1"
$IconFile = Join-Path $ProjectDir "static\assets\farm_icon.ico"

$WshShell = New-Object -ComObject WScript.Shell
$Shortcut = $WshShell.CreateShortcut($TempAsciiLnk)
$Shortcut.TargetPath = "$env:SystemRoot\System32\WindowsPowerShell\v1.0\powershell.exe"
$Shortcut.Arguments = "-NoProfile -WindowStyle Hidden -ExecutionPolicy Bypass -File `"$LaunchScript`""
$Shortcut.WorkingDirectory = $ProjectDir
if (Test-Path $IconFile) {
    $Shortcut.IconLocation = "$IconFile,0"
}
$Shortcut.Description = "Trang trai T&P - He Thong Quan Ly Trang Trai Thong Minh 3D"
$Shortcut.WindowStyle = 7
$Shortcut.Save()

if (Test-Path $FinalUnicodeLnk) {
    Remove-Item -LiteralPath $FinalUnicodeLnk -Force
}
Move-Item -LiteralPath $TempAsciiLnk -Destination $FinalUnicodeLnk -Force
Write-Output "CREATED_SHORTCUT: $FinalUnicodeLnk"
