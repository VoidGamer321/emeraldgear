# EmeraldGear Add-on

This branch adds a Bedrock 1.21.132 behavior + resource pack implementing Emerald armor and sword with the "Explorer" effect and villager trades.

Install & test:
1. Download the `behavior_pack` and `resource_pack` folders from this branch and place them into your `com.mojang/behavior_packs` and `com.mojang/resource_packs` folders, or import the packs into Minecraft.
2. Enable Experimental Gameplay and the Beta Scripting API in the world settings.
3. Enable the Behavior Pack first, then the Resource Pack.
4. Start the world and check script logs.

Notes:
- The pack requires Beta scripting/experimental features.
- The repository currently contains placeholder images where you will later add the final textures and models. Use the included scripts in `tools/` to recolor and split a supplied armor sheet if desired.

Files added in this branch:
- behavior_pack/ (manifest, items, scripts, config, trade_tables)
- resource_pack/ (manifest, atlas mapping)
- tools/ (recolor_and_split scripts)

I did NOT include the armor-sheet you previously supplied; that file was removed per your request.

If you want me to add the final images later, upload them to the branch path `resource_pack/textures/items/` and `resource_pack/textures/models/` and I will commit them for you.
