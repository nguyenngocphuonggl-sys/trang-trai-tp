# Tạo hoặc cập nhật nút tắt (Desktop Shortcut) trên màn hình chính Windows
$DesktopDir = [Environment]::GetFolderPath("Desktop")
$TempAsciiLnk = Join-Path $DesktopDir "AgriTwin3D_Temp.lnk"
$FinalUnicodeLnk = Join-Path $DesktopDir "Quản Lý Vườn Cà Phê 3D.lnk"

$WshShell = New-Object -ComObject WScript.Shell
$Shortcut = $WshShell.CreateShortcut($TempAsciiLnk)
$Shortcut.TargetPath = "C:\Windows\System32\WindowsPowerShell\v1.0\powershell.exe"
$Shortcut.Arguments = '-NoProfile -WindowStyle Hidden -ExecutionPolicy Bypass -File "i:\Quan ly vuon ca phe\launch_app.ps1"'
$Shortcut.WorkingDirectory = "i:\Quan ly vuon ca phe"
$Shortcut.IconLocation = "i:\Quan ly vuon ca phe\static\assets\farm_icon.ico,0"
$Shortcut.Description = "He Thong Quan Ly Trang Trai Thong Minh 3D (Ca phe - Ho tieu - Xen canh)"
$Shortcut.WindowStyle = 7
$Shortcut.Save()

if (Test-Path $FinalUnicodeLnk) {
    Remove-Item -LiteralPath $FinalUnicodeLnk -Force
}
Move-Item -LiteralPath $TempAsciiLnk -Destination $FinalUnicodeLnk -Force
Write-Output "CREATED_SHORTCUT: $FinalUnicodeLnk"
