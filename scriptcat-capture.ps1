# Run with pwsh -File ./scriptcat-capture.ps1 -Title '周末骑行路线对比'
param([Parameter(Mandatory)][string]$Title)
$ErrorActionPreference='Stop'
Add-Type -AssemblyName UIAutomationClient,UIAutomationTypes,System.Windows.Forms,System.Drawing
Add-Type 'using System;using System.Runtime.InteropServices;public class ShotWindow{[DllImport("user32.dll")]public static extern IntPtr GetForegroundWindow();}'
$folder=Join-Path $PSScriptRoot ('shots-'+(Get-Date -Format yyyyMMdd-HHmmss))
New-Item -ItemType Directory -Path $folder | Out-Null
$steps=[ordered]@{
 table='滚动到表格，悬停显示四个工具按钮'
 fold='让折叠代码块完整显示在画面中央'
 code='打开代码图片导出弹窗'
 settings='打开设置中的代码块页'
 select='选中一条回答，显示底部工具栏'
 format='点击导出选中，显示格式弹窗'
 templates='点击 Markdown，显示模板弹窗'
}
foreach($key in $steps.Keys){
  do {
    Read-Host "$($steps[$key])。回车后有 8 秒切到 Chrome 并摆好画面" | Out-Null
    Start-Sleep -Seconds 8
    $handle=[ShotWindow]::GetForegroundWindow()
    $w=[Windows.Automation.AutomationElement]::FromHandle($handle)
    if(!$w.Current.Name.Contains($Title) -or $w.Current.Name -notlike '*DeepSeek*Google Chrome*'){throw '请确认前台窗口和对话标题'}
    $doc=$w.FindFirst([Windows.Automation.TreeScope]::Descendants,[Windows.Automation.PropertyCondition]::new([Windows.Automation.AutomationElement]::ControlTypeProperty,[Windows.Automation.ControlType]::Document))
    $r=$doc.Current.BoundingRectangle
    $bitmap=[Drawing.Bitmap]::new([int]$r.Width,[int]$r.Height)
    $g=[Drawing.Graphics]::FromImage($bitmap)
    try {
      $g.CopyFromScreen([int]$r.X,[int]$r.Y,0,0,$bitmap.Size)
      if([ShotWindow]::GetForegroundWindow() -ne $handle){throw '窗口已切换'}
      $bitmap.Save((Join-Path $folder "raw-$key.png"),[Drawing.Imaging.ImageFormat]::Png)
    } finally {$g.Dispose();$bitmap.Dispose()}
  } while ((Read-Host "已保存 raw-$key.png，输入 r 重拍，回车继续") -eq 'r')
}
node "$PSScriptRoot/scriptcat-crop.cjs" $folder "$folder/finished"
if($LASTEXITCODE){throw "请检查原图 $folder"}
Write-Output "请核对成品 $folder/finished 后替换商店图片"
