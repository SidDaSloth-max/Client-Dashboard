# Usage: powershell -File make-post-image.ps1 -Src <photo> -Dst <out.jpg> -Caption "short text" [-Logo]
# Makes a 1080x1350 (4:5) JPEG with a small caption bar over the photo. Honors EXIF rotation.
# -Logo: centers the image on white instead of cropping (for logo-only clients).
param([string]$Src,[string]$Dst,[string]$Caption,[switch]$Logo)
Add-Type -AssemblyName System.Drawing
$im=[Drawing.Image]::FromFile($Src)
if($im.PropertyIdList -contains 0x0112){switch($im.GetPropertyItem(0x0112).Value[0]){3{$im.RotateFlip('Rotate180FlipNone')}6{$im.RotateFlip('Rotate90FlipNone')}8{$im.RotateFlip('Rotate270FlipNone')}}}
$W=1080;$H=1350
$bmp=New-Object Drawing.Bitmap $W,$H;$g=[Drawing.Graphics]::FromImage($bmp)
$g.InterpolationMode='HighQualityBicubic';$g.SmoothingMode='AntiAlias';$g.TextRenderingHint='AntiAliasGridFit'
if($Logo){
  $g.Clear('White');$s=[math]::Min(900/$im.Width,900/$im.Height);$dw=$im.Width*$s;$dh=$im.Height*$s
  $g.DrawImage($im,($W-$dw)/2,($H-$dh)/2-60,$dw,$dh)
}else{
  $g.Clear('Black');$s=[math]::Max($W/$im.Width,$H/$im.Height);$sw=$W/$s;$sh=$H/$s
  $g.DrawImage($im,(New-Object Drawing.Rectangle 0,0,$W,$H),[int](($im.Width-$sw)/2),[int](($im.Height-$sh)/2),[int]$sw,[int]$sh,'Pixel')
}
if($Caption){ # no -Caption = plain photo with no text on it
$f=New-Object Drawing.Font 'Georgia',44,([Drawing.FontStyle]::Bold)
$sz=$g.MeasureString($Caption,$f);$bw=$sz.Width+80;$bh=$sz.Height+40;$x=($W-$bw)/2;$y=$H-$bh-70
$g.FillRectangle((New-Object Drawing.SolidBrush ([Drawing.Color]::FromArgb(165,0,0,0))),$x,$y,$bw,$bh)
$g.DrawString($Caption,$f,[Drawing.Brushes]::White,$x+40,$y+20)
}
$bmp.Save($Dst,[Drawing.Imaging.ImageFormat]::Jpeg);$g.Dispose();$bmp.Dispose();$im.Dispose()
