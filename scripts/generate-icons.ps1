$ErrorActionPreference = "Stop"
Add-Type -AssemblyName System.Drawing

$scriptDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$rootDir = Resolve-Path (Join-Path $scriptDir "..")

function New-RoundedRectPath {
    param([float]$x, [float]$y, [float]$w, [float]$h, [float]$r)
    $path = New-Object System.Drawing.Drawing2D.GraphicsPath
    $d = $r * 2
    $path.AddArc($x, $y, $d, $d, 180, 90)
    $path.AddArc($x + $w - $d, $y, $d, $d, 270, 90)
    $path.AddArc($x + $w - $d, $y + $h - $d, $d, $d, 0, 90)
    $path.AddArc($x, $y + $h - $d, $d, $d, 90, 90)
    $path.CloseFigure()
    return $path
}

function Render-KeryxLogo {
    param(
        [int]$size,
        [ValidateSet("dark", "light")]
        [string]$variant
    )

    $bmp = New-Object System.Drawing.Bitmap($size, $size, [System.Drawing.Imaging.PixelFormat]::Format32bppArgb)
    $g = [System.Drawing.Graphics]::FromImage($bmp)
    $g.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::AntiAlias
    $g.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
    $g.PixelOffsetMode = [System.Drawing.Drawing2D.PixelOffsetMode]::HighQuality
    $g.TextRenderingHint = [System.Drawing.Text.TextRenderingHint]::AntiAlias
    $g.Clear([System.Drawing.Color]::Transparent)

    $pad = $size * 0.039
    $boxW = $size - ($pad * 2)
    $radius = $size * 0.21

    $rectPath = New-RoundedRectPath -x $pad -y $pad -w $boxW -h $boxW -r $radius

    # Fondo con degradado diagonal
    if ($variant -eq "dark") {
        $c1 = [System.Drawing.Color]::FromArgb(255, 38, 29, 23)   # #261D17
        $c2 = [System.Drawing.Color]::FromArgb(255, 16, 12, 9)    # #100C09
        $glowCenter = [System.Drawing.Color]::FromArgb(72, 226, 152, 68)
        $glowEdge = [System.Drawing.Color]::FromArgb(0, 226, 152, 68)
        $rimColor = [System.Drawing.Color]::FromArgb(62, 228, 168, 96)
        $glyphTop = [System.Drawing.Color]::FromArgb(255, 255, 248, 235) # #FFF8EB
        $glyphBot = [System.Drawing.Color]::FromArgb(255, 228, 157, 76)  # #E49D4C
        $shadowColor = [System.Drawing.Color]::FromArgb(110, 0, 0, 0)
    } else {
        $c1 = [System.Drawing.Color]::FromArgb(255, 250, 246, 238) # #FAF6EE
        $c2 = [System.Drawing.Color]::FromArgb(255, 232, 222, 201) # #E8DEC9
        $glowCenter = [System.Drawing.Color]::FromArgb(95, 255, 255, 255)
        $glowEdge = [System.Drawing.Color]::FromArgb(0, 255, 255, 255)
        $rimColor = [System.Drawing.Color]::FromArgb(120, 201, 184, 155) # #C9B89B
        $glyphTop = [System.Drawing.Color]::FromArgb(255, 42, 27, 18)    # #2A1B12
        $glyphBot = [System.Drawing.Color]::FromArgb(255, 133, 72, 22)   # #854816
        $shadowColor = [System.Drawing.Color]::FromArgb(30, 120, 74, 28)
    }

    $bgBrush = New-Object System.Drawing.Drawing2D.LinearGradientBrush(
        (New-Object System.Drawing.PointF($pad, $pad)),
        (New-Object System.Drawing.PointF(($size - $pad), ($size - $pad))),
        $c1,
        $c2
    )
    $g.FillPath($bgBrush, $rectPath)

    # Resplandor radial suave dentro de la silueta redondeada
    $oldClip = $g.Clip
    $g.SetClip($rectPath)

    $glowRect = New-Object System.Drawing.RectangleF(
        ($size * 0.08),
        ($size * 0.02),
        ($size * 0.84),
        ($size * 0.84)
    )
    $glowPath = New-Object System.Drawing.Drawing2D.GraphicsPath
    $glowPath.AddEllipse($glowRect)
    $pBrush = New-Object System.Drawing.Drawing2D.PathGradientBrush($glowPath)
    $pBrush.CenterColor = $glowCenter
    $pBrush.SurroundColors = @($glowEdge)
    $g.FillEllipse($pBrush, $glowRect)

    # Glifo griego κ (kappa minúscula, U+03BA) con Palatino Linotype
    $kappa = [string][char]0x03BA
    $family = New-Object System.Drawing.FontFamily("Palatino Linotype")
    $fontStyle = [System.Drawing.FontStyle]::Regular
    $sf = [System.Drawing.StringFormat]::GenericTypographic

    # Medimos en tamaño base para escalar al 56% del alto interior con centrado óptico exacto
    $baseEm = 200.0
    $glyphPath = New-Object System.Drawing.Drawing2D.GraphicsPath
    $glyphPath.AddString($kappa, $family, [int]$fontStyle, $baseEm, (New-Object System.Drawing.PointF(0, 0)), $sf)
    $bounds = $glyphPath.GetBounds()

    $targetH = $size * 0.56
    $scale = $targetH / $bounds.Height
    $scaledW = $bounds.Width * $scale
    $scaledH = $bounds.Height * $scale

    # Centrado óptico (ligero desplazamiento hacia la izquierda/arriba para balance visual de κ)
    $offsetX = (($size - $scaledW) / 2.0) - ($bounds.X * $scale) - ($size * 0.005)
    $offsetY = (($size - $scaledH) / 2.0) - ($bounds.Y * $scale) - ($size * 0.008)

    $mat = New-Object System.Drawing.Drawing2D.Matrix
    $mat.Translate($offsetX, $offsetY)
    $mat.Scale($scale, $scale)
    $glyphPath.Transform($mat)
    $finalBounds = $glyphPath.GetBounds()

    # Sombra muy sutil detrás del glifo
    $shadowPath = $glyphPath.Clone()
    $shadowMat = New-Object System.Drawing.Drawing2D.Matrix
    $shadowMat.Translate(0, ($size * 0.018))
    $shadowPath.Transform($shadowMat)
    $shadowBrush = New-Object System.Drawing.SolidBrush($shadowColor)
    $g.FillPath($shadowBrush, $shadowPath)

    # Degradado vertical editorial sobre la κ griega
    $glyphBrush = New-Object System.Drawing.Drawing2D.LinearGradientBrush(
        (New-Object System.Drawing.PointF($finalBounds.Left, $finalBounds.Top)),
        (New-Object System.Drawing.PointF($finalBounds.Right, $finalBounds.Bottom)),
        $glyphTop,
        $glyphBot
    )
    $g.FillPath($glyphBrush, $glyphPath)

    # Restaurar clip y dibujar borde interior sutil
    $g.Clip = $oldClip
    $penWidth = [Math]::Max(1.0, $size * 0.016)
    $inset = $pad + ($penWidth / 2.0)
    $rimPath = New-RoundedRectPath -x $inset -y $inset -w ($size - $inset * 2) -h ($size - $inset * 2) -r ($radius - ($penWidth / 2.0))
    $rimPen = New-Object System.Drawing.Pen($rimColor, $penWidth)
    $g.DrawPath($rimPen, $rimPath)

    # Limpieza
    $rimPen.Dispose(); $rimPath.Dispose()
    $glyphBrush.Dispose(); $shadowBrush.Dispose(); $shadowPath.Dispose()
    $mat.Dispose(); $shadowMat.Dispose(); $glyphPath.Dispose()
    $sf.Dispose(); $family.Dispose()
    $pBrush.Dispose(); $glowPath.Dispose()
    $bgBrush.Dispose(); $rectPath.Dispose()
    $g.Dispose()

    return $bmp
}

function Save-Png {
    param([System.Drawing.Bitmap]$bmp, [string]$destPath)
    $dir = Split-Path -Parent $destPath
    if (-not (Test-Path $dir)) { New-Item -ItemType Directory -Force -Path $dir | Out-Null }
    $bmp.Save($destPath, [System.Drawing.Imaging.ImageFormat]::Png)
}

function Save-Bmp24 {
    param([System.Drawing.Bitmap]$bmp32, [string]$destPath)
    $dir = Split-Path -Parent $destPath
    if (-not (Test-Path $dir)) { New-Item -ItemType Directory -Force -Path $dir | Out-Null }
    $bmp24 = New-Object System.Drawing.Bitmap($bmp32.Width, $bmp32.Height, [System.Drawing.Imaging.PixelFormat]::Format24bppRgb)
    $g = [System.Drawing.Graphics]::FromImage($bmp24)
    $g.DrawImage($bmp32, 0, 0, $bmp32.Width, $bmp32.Height)
    $g.Dispose()
    $bmp24.Save($destPath, [System.Drawing.Imaging.ImageFormat]::Bmp)
    $bmp24.Dispose()
}

# 1. Íconos principales (versión CLARA por defecto para exe/instalador y ambas variantes web)
$light1024 = Render-KeryxLogo -size 1024 -variant "light"
Save-Png -bmp $light1024 -destPath (Join-Path $rootDir "src-tauri\app-icon.png")

$dark256 = Render-KeryxLogo -size 256 -variant "dark"
Save-Png -bmp $dark256 -destPath (Join-Path $rootDir "public\keryx-icon-dark.png")

$light256 = Render-KeryxLogo -size 256 -variant "light"
Save-Png -bmp $light256 -destPath (Join-Path $rootDir "public\keryx-icon-light.png")

# 2. NSIS header (150x57) con logo claro
$header = New-Object System.Drawing.Bitmap(150, 57, [System.Drawing.Imaging.PixelFormat]::Format32bppArgb)
$gh = [System.Drawing.Graphics]::FromImage($header)
$gh.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::AntiAlias
$gh.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
$gh.Clear([System.Drawing.Color]::FromArgb(255, 244, 241, 234))
$accentBrush = New-Object System.Drawing.SolidBrush([System.Drawing.Color]::FromArgb(255, 200, 130, 56))
$gh.FillRectangle($accentBrush, 0, 55, 150, 2)
$gh.DrawImage($light256, 99, 6, 44, 44)
$accentBrush.Dispose(); $gh.Dispose()
Save-Bmp24 -bmp32 $header -destPath (Join-Path $rootDir "src-tauri\icons\nsis-header.bmp")
$header.Dispose()

# 3. NSIS sidebar (164x314) con logo claro
$sidebar = New-Object System.Drawing.Bitmap(164, 314, [System.Drawing.Imaging.PixelFormat]::Format32bppArgb)
$gs = [System.Drawing.Graphics]::FromImage($sidebar)
$gs.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::AntiAlias
$gs.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
$sbBrush = New-Object System.Drawing.Drawing2D.LinearGradientBrush(
    (New-Object System.Drawing.PointF(0, 0)),
    (New-Object System.Drawing.PointF(0, 314)),
    [System.Drawing.Color]::FromArgb(255, 30, 23, 20),
    [System.Drawing.Color]::FromArgb(255, 14, 12, 11)
)
$gs.FillRectangle($sbBrush, 0, 0, 164, 314)
$gs.DrawImage($light256, 28, 38, 108, 108)
$sbBrush.Dispose(); $gs.Dispose()
Save-Bmp24 -bmp32 $sidebar -destPath (Join-Path $rootDir "src-tauri\icons\nsis-sidebar.bmp")
$sidebar.Dispose()

$light1024.Dispose()
$dark256.Dispose()
$light256.Dispose()

Write-Output "Generated Keryx Greek kappa icons (light + dark) and NSIS BMP assets."
