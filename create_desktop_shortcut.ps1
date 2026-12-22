# Tạo hoặc cập nhật nút tắt (Shortcut) có biểu tượng xanh của Trang trại T&P
# Dùng đường dẫn động ($PSScriptRoot) nên chạy đúng trên MỌI máy tính / ổ đĩa.
$ProjectDir = $PSScriptRoot
$DesktopDir = [Environment]::GetFolderPath("Desktop")
$LaunchScript = Join-Path $ProjectDir "launch_app.ps1"
$IconFile = Join-Path $ProjectDir "static\assets\farm_icon.ico"

function New-FarmShortcut {
    param(
        [string]$TargetDir,
        [string]$DisplayName
    )
    $TempAsciiLnk = Join-Path $TargetDir "TrangTraiTP_Temp.lnk"
    $FinalLnk = Join-Path $TargetDir "$DisplayName.lnk"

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

    if (Test-Path -LiteralPath $FinalLnk) {
        Remove-Item -LiteralPath $FinalLnk -Force
    }
    Move-Item -LiteralPath $TempAsciiLnk -Destination $FinalLnk -Force
    Write-Output "CREATED_SHORTCUT: $FinalLnk"
}

# 1. Tạo nút tắt ngoài màn hình Desktop Windows
New-FarmShortcut -TargetDir $DesktopDir -DisplayName "Trang trại T&P"

# 2. Tạo thêm nút tắt có icon xanh ngay trong thư mục dự án (để dễ bấm mở ngay)
New-FarmShortcut -TargetDir $ProjectDir -DisplayName "Mở Trang trại T&P"
