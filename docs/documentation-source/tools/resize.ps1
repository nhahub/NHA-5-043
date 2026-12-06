param([string]$ListFile, [string]$OutDir, [int]$MaxW = 1400, [int]$MaxH = 6000, [long]$Quality = 82)
Add-Type -AssemblyName System.Drawing
New-Item -ItemType Directory -Force $OutDir | Out-Null
$codec = [System.Drawing.Imaging.ImageCodecInfo]::GetImageEncoders() | Where-Object { $_.MimeType -eq 'image/jpeg' }
$params = New-Object System.Drawing.Imaging.EncoderParameters 1
$params.Param[0] = New-Object System.Drawing.Imaging.EncoderParameter ([System.Drawing.Imaging.Encoder]::Quality), $Quality
foreach ($line in Get-Content -Encoding UTF8 $ListFile) {
  if (-not $line.Trim()) { continue }
  $parts = $line.Split('|')
  $src = $parts[0]; $name = $parts[1]
  $img = [System.Drawing.Image]::FromFile($src)
  $scale = [Math]::Min(1.0, [Math]::Min($MaxW / $img.Width, $MaxH / $img.Height))
  $w = [int]($img.Width * $scale); $h = [int]($img.Height * $scale)
  $bmp = New-Object System.Drawing.Bitmap $w, $h
  $g = [System.Drawing.Graphics]::FromImage($bmp)
  $g.Clear([System.Drawing.Color]::White)
  $g.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
  $g.DrawImage($img, 0, 0, $w, $h)
  $out = Join-Path $OutDir ($name + '.jpg')
  $bmp.Save($out, $codec, $params)
  "{0} {1}x{2} -> {3}x{4}" -f $name, $img.Width, $img.Height, $w, $h
  $g.Dispose(); $bmp.Dispose(); $img.Dispose()
}
