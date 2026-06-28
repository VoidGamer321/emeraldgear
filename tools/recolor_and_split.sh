#!/bin/bash
# tools/recolor_and_split.sh
# Requires ImageMagick (magick)
# Usage: ./recolor_and_split.sh

set -e
ORIG_DIR="resource_pack/originals"
OUT_DIR="resource_pack/textures/items"
mkdir -p "$OUT_DIR"

# Tints (example hex) - adjust as needed
TINT="#00C48B"

# sword
magick "$ORIG_DIR/diamond_sword.png" -alpha set -fill "$TINT" -colorize 60% "$OUT_DIR/emerald_sword.png"

# armor sheet tint
magick "$ORIG_DIR/diamond_armor_sheet.png" -alpha set -fill "$TINT" -colorize 60% "$ORIG_DIR/emerald_armor_sheet_tinted.png"

# The crop coordinates below are for a typical armor sheet layout. If your sheet differs, open the tinted sheet and adjust.
# Helmet (example coords)
magick "$ORIG_DIR/emerald_armor_sheet_tinted.png" -crop 16x16+8+8 +repage "$OUT_DIR/emerald_helmet.png"
# Chestplate (example coords)
magick "$ORIG_DIR/emerald_armor_sheet_tinted.png" -crop 16x16+8+24 +repage "$OUT_DIR/emerald_chestplate.png"
# Leggings (example coords)
magick "$ORIG_DIR/emerald_armor_sheet_tinted.png" -crop 16x16+8+40 +repage "$OUT_DIR/emerald_leggings.png"
# Boots (example coords)
magick "$ORIG_DIR/emerald_armor_sheet_tinted.png" -crop 16x16+8+56 +repage "$OUT_DIR/emerald_boots.png"

echo "Generated emerald item textures in $OUT_DIR"
