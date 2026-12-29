#!/bin/bash
# rebuilds the hero from the CC0 sources; see CREDITS.md
D="/home/user/nafisrayan/animate-rigged-humanoid-no-blender"; H="$D/Universal Base Characters[Standard]/Universal Base Characters[Standard]/Hairstyles/Rigged to Head Bone/glTF (Godot -Unreal)"
python3 "$(dirname "$0")/blender/build_hero.py" "$D/test/human_male.glb" "$H" "$1" $2
