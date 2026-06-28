# PowerShell version - tools/recolor_and_split.ps1
param()
$origDir = "resource_pack/originals"
$outDir = "resource_pack/textures/items"
New-Item -ItemType Directory -Force -Path $outDir > $null
$tint = "#00C48B"
magick "$origDir\diamond_sword.png" -alpha set -fill $tint -colorize 60% "$outDir\emerald_sword.png"
magick "$origDir\diamond_armor_sheet.png" -alpha set -fill $tint -colorize 60% "$origDir\emerald_armor_sheet_tinted.png"
magick "$origDir\emerald_armor_sheet_tinted.png" -crop 16x16+8+8 +repage "$outDir\emerald_helmet.png"
magick "$origDir\emerald_armor_sheet_tinted.png" -crop 16x16+8+24 +repage "$outDir\emerald_chestplate.png"
magick "$origDir\emerald_armor_sheet_tinted.png" -crop 16x16+8+40 +repage "$outDir\emerald_leggings.png"
magick "$origDir\emerald_armor_sheet_tinted.png" -crop 16x16+8+56 +repage "$outDir\emerald_boots.png"
Write-Output "Generated emerald item textures in $outDir"
