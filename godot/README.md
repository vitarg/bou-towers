# Bou Towers · Godot

Из каталога `godot/` с Godot 4.7.2 и штатным шаблоном **Web** той же версии:

```sh
godot --headless --import
godot --headless -s tests/battle_test.gd
godot --headless -s tests/campaign_test.gd
godot --headless -s tests/locale_test.gd
godot
./build.sh
python3 -m http.server 3000 --directory ../dist/godot
```

Запуск в браузере — http://localhost:3000/ с WebGL 2. Сборка однопоточная. Для экспорта в другую папку укажите её первым аргументом `./build.sh`. Установка пакетов npm для этой версии не требуется.
