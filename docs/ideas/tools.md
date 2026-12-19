# Каталог инструментов

[Посты авторов](../../IDEAS.md#находки) · [Мир и освещение](world.md) · [Анимация](animation.md)

Для «Горных башен» отправная точка — Three.js, WebGL 2 и автономный [файл игры](../../README.md#запуск). Сначала выбрать одну задачу и проверить идею на одной сцене. Инструменты для других движков пригодятся для изучения приёмов или отдельных прототипов.

Каждый репозиторий указан один раз. В последнем столбце перечислены авторы постов. В подборке Liyana адреса обрезаны, полные ссылки восстановлены по названию проекта и владельцу. Новые инструменты в игре не тестировались.

- **Сцена** — [браузер](#игра-в-браузере), [рельеф](#рельеф-и-графика), [физика и маршруты](#физика-и-маршруты).
- **Оформление** — [анимация интерфейса](#анимация-и-интерфейс), [частицы и звук](#частицы-и-звук), [модели](#модели-и-движение), [ролики и 2D](#ролики-и-двухмерная-графика).
- **Разработка** — [другие движки](#другие-движки-и-редакторы), [работа с ИИ](#организация-разработки-с-ии).

## Игра в браузере

После правок можно снова запустить первую волну в браузере. Сравним два снимка одного момента и посмотрим, все ли башни остались на месте.

| Инструмент | Для чего пригодится | Источники |
| --- | --- | --- |
| [Three.js](https://github.com/mrdoob/three.js) | Уже задаёт вид с камеры, рисует модели, передаёт вид камня и дерева при разном свете и показывает движение персонажей. | Özgür Atilla, plus |
| [Three.js Game Skills](https://github.com/majidmanzarpour/threejs-game-skills) | Примеры того, как попросить ИИ собрать сцену, добавить кнопки и проверить результат. | Özgür Atilla |
| [Playwright](https://github.com/microsoft/playwright) | Автоматически запускать [первую волну](mechanics.md#проверка-первой-волны), сравнивать снимки игры и записывать ошибки браузера. | Özgür Atilla |
| [meshoptimizer](https://github.com/zeux/meshoptimizer) | Убирать из далёких моделей незаметные детали, менять порядок хранения данных и сжимать их перед загрузкой. | Liyana |

## Рельеф и графика

Попробуем добавить туман в горах. Посмотрим с игровой камеры, видны ли на тропе первые противники.

| Инструмент | Для чего пригодится | Источники |
| --- | --- | --- |
| [3D Game Shaders for Beginners](https://github.com/lettier/3d-game-shaders-for-beginners) | Примеры кода Дэвида Леттье. В [разборе эффектов](world.md#как-выбирать-эффекты) можно выбрать, с чего начать. Есть главы о воде, тумане и контурах. | Yarry |
| [FastNoise2](https://github.com/Auburn/FastNoise2) | Накладывать мелкие неровности на крупные холмы и сразу видеть форму склонов в редакторе. | Liyana |
| [Material Maker](https://github.com/RodZill4/material-maker) | Шаг за шагом создавать рисунок камня, травы или мха и рисовать прямо на модели. | Liyana |
| [Terrain3D](https://github.com/TokisanGames/Terrain3D) | Посмотреть, как в Godot соединяют участки гор, задают высоту земли и упрощают дальние деревья. | Liyana |
| [Voxel Tools for Godot](https://github.com/Zylann/godot_voxel) | Сделать гору, в которой можно вырыть пещеру или оставить выступ скалы над тропой. | Liyana |

## Анимация и интерфейс

Пусть башня в кольце чуть подрастает, когда на неё наводят мышь. Проведём мышью от лучников к пушке и проверим, понятно ли, какую башню купим.

| Инструмент | Для чего пригодится | Источники |
| --- | --- | --- |
| [Anime.js](https://github.com/juliangarnier/anime) | Задать, в каком порядке и с какими паузами появляются стены и крыша. | plus |
| [Motion](https://github.com/motiondivision/motion) | Плавно увеличивать картинку башни в кольце и возвращать ей прежний размер. | plus |
| [React Spring](https://github.com/pmndrs/react-spring) | В React менять вес картинки, жёсткость пружины и силу торможения, чтобы подобрать отскок. | plus |
| [mo.js](https://github.com/mojs/mojs) | При нажатии на кнопку на миг показать расходящиеся от неё линии или круги. | plus |
| [Flubber](https://github.com/veltman/flubber) | Плавно превратить один контур значка в другой. | plus |
| [KUTE.js](https://github.com/thednp/kute.js) | Показать, как у значка в формате SVG прорисовываются линии и меняется форма. | plus |
| [AnimXYZ](https://github.com/ingram-projects/animxyz) | С помощью стилей страницы (CSS) показать заголовок, текст и кнопки по очереди. | plus |
| [Lottie Web](https://github.com/airbnb/lottie-web) | Проиграть в браузере заранее подготовленное движение нарисованного значка. | plus |
| [Rive Runtime](https://github.com/rive-app/rive-runtime) | Задать, как выглядит значок в покое, при наведении и при нажатии. | plus |

## Частицы и звук

Когда камень ложится на стену, можно добавить пыль и короткий стук. Замедлим запись и проверим, совпадают ли пыль и звук с ударом.

| Инструмент | Для чего пригодится | Источники |
| --- | --- | --- |
| [tsParticles](https://github.com/tsparticles/tsparticles) | В браузере подобрать, как далеко разлетаются искры и как быстро оседает пыль. | plus |
| [Effekseer](https://github.com/effekseer/Effekseer) | Собрать в редакторе облачко пыли, посмотреть его в движении или сохранить каждый кадр отдельно. | Liyana |
| [pixelfx](https://github.com/patch-gg/pixelfx) | Короткие примеры кода, который рисует эффекты из цветных квадратиков. | Özgür Atilla |
| [ElevenLabs](https://elevenlabs.io/mcp) | Подобрать звук удара камня при строительстве башни без музыкального сопровождения. | Kimo, KANA |

## Модели и движение

Попробуем перенести в игру шаги, которые нарисовали для жителя аула. Проверим, не скользят ли его ноги по земле.

| Инструмент | Для чего пригодится | Источники |
| --- | --- | --- |
| [Blender](https://github.com/blender/blender) | Сделать и [проверить модель в движении](animation.md#как-проверить-нового-бойца). Настроить [видимую глубину щелей между камнями](world.md#щели-между-камнями) при повороте камеры. | plus, Atomic |
| [MCP for Blender](https://github.com/ahujasid/mcp-for-blender) | Подключить ИИ к Blender через MCP, чтобы он мог работать с открытой сценой. | Özgür Atilla, Kensei |
| [Blender Skills · arjun988](https://github.com/arjun988/blender-skills) | Инструкции о том, как начать с простой формы и сохранить готовый предмет для игры. | Özgür Atilla, Kensei |
| [Blender Skills · EL4CTEO](https://github.com/EL4CTEO/blender-skills) | Инструкции о том, как разместить рисунок на модели, настроить её скелет для движения и проверить результат. | Kensei |
| [trimesh](https://github.com/mikedh/trimesh) | С помощью Python измерить модель и найти в ней щели и отдельные кусочки. | Kensei |
| [DreamUV](https://github.com/leukbaars/DreamUV) | Выровнять рисунок прямо на модели и подобрать его размер. | Kensei |
| [BakeLab 2](https://github.com/specoolar/Blender-BakeLab2) | Сохранить мелкие детали поверхности в картинках и наложить их на простую модель. | Kensei |
| [GameRig](https://github.com/Arminando/GameRig) | Подготовить скелет персонажа, чтобы в игре можно было двигать его руками и ногами. | Kensei |
| [Animation Retargeting](https://github.com/Mwni/blender-animation-retargeting) | В Blender перенести движения одного персонажа на скелет другого. | Kensei |
| [ozz-animation](https://github.com/guillaumeblanc/ozz-animation) | Изучить, как в своей игре хранить и воспроизводить движения скелета и плавно переходить от ходьбы к бегу. | Liyana |
| [glTF Blender I/O](https://github.com/KhronosGroup/glTF-Blender-IO) | Перенести модель вместе с движениями из Blender в браузер и обратно в файле glTF или GLB. | Kensei |
| [Game Asset Creation Toolset](https://github.com/mrven/Blender-Asset-Creation-Toolset) | Разложить поверхности моделей на плоскости для рисования и сохранить сразу несколько предметов. | Kensei |
| [Blender for Unreal Engine](https://github.com/xavier150/Blender-For-UnrealEngine-Addons) | Перенести модели, скелеты и движения персонажей в Unreal Engine. | Kensei |
| [Blender to Unity FBX Exporter](https://github.com/EdyJ/blender-to-unity-fbx-exporter) | Перенести модель из Blender в Unity, сохранив её размер и поворот. | Kensei |

## Ролики и двухмерная графика

В коротком ролике можно показать, куда достаёт стрела башни. Остановим ролик на выстреле и проверим, видна ли граница дальности.

| Инструмент | Для чего пригодится | Источники |
| --- | --- | --- |
| [Remotion Skills](https://github.com/remotion-dev/skills) | Инструкции о том, как собрать ролик из готовых частей приложения на React. | plus |
| [Motion Canvas](https://github.com/motion-canvas/motion-canvas) | Показать подпись и схему в тот момент ролика, когда начинается нужное движение. | plus |
| [Manim](https://github.com/ManimCommunity/manim) | Показать, как по изогнутой линии выложить камни арки. | plus |
| [Inochi2D](https://github.com/Inochi2D/inochi2d) | Показать движение персонажа, сгибая и растягивая части плоского рисунка. | plus |
| [OpenToonz](https://github.com/opentoonz/opentoonz) | Нарисовать каждый кадр движения вручную. | plus |
| [Synfig](https://github.com/synfig/synfig) | Нарисовать начальную и конечную позы персонажа, а кадры между ними получить автоматически. | plus |
| [SpriteCook](https://spritecook.ai/agents) | Сделать предметы и участки карты из цветных квадратиков в одном стиле. [Пояснение автора о графике и звуке](https://x.com/asynkimo/status/2127706282463199643). | Kimo |
| Nano Banana 3 | Попробовать показать движение [по схеме](animation.md#один-шаг-для-разных-лошадей) или [по одному рисунку](animation.md#как-оживить-знамя-на-картинке). Совместить [кадры и график частот звука](animation.md#кадры-и-звук-в-одном-изображении). По рисунку камня получить [схемы глубины и наклона поверхности](world.md#щели-между-камнями). | Grzegorz Tańczyk, fofr, Atomic |

## Физика и маршруты

Если жители смогут свободно ходить по аулу, им понадобится путь между домами. Поставим на пути забор и посмотрим, найдёт ли житель обход.

| Инструмент | Для чего пригодится | Источники |
| --- | --- | --- |
| [Rapier](https://github.com/dimforge/rapier) | Сравнить в браузере, как камни сталкиваются на плоскости и в объёмной сцене. | Özgür Atilla |
| [Jolt Physics](https://github.com/jrouwe/JoltPhysics) | Изучить, как объёмный камень катится по склону и ударяется о землю. | Liyana |
| [Matter.js](https://github.com/liabru/matter-js) | На плоской схеме проверить, как падает и отскакивает камень. | plus |
| [Recast Navigation](https://github.com/recastnavigation/recastnavigation) | Отметить, где можно пройти, и найти путь в обход преград, если жители смогут свободно ходить по аулу. | Liyana |

## Другие движки и редакторы

Проверим на маленькой карте, как ограничить стройку. Игра должна разрешить поставить башню у дороги и запретить в поле.

| Инструмент | Для чего пригодится | Источники |
| --- | --- | --- |
| [Godot](https://github.com/godotengine/godot) | На примерах KANA и Kimo посмотреть, как программа собирает сцену по правилам и приводит её в движение. | Özgür Atilla, plus, Kimo, KANA |
| [Godot AI](https://github.com/hi-godot/godot-ai) | Подключить ИИ к открытому редактору Godot. | Özgür Atilla |
| [Unity MCP](https://github.com/CoplayDev/unity-mcp) | Поручить ИИ менять сцену и код в Unity, запускать проверки и собирать игру. | Özgür Atilla |
| [Unreal Engine Skills](https://github.com/EpicGames/unreal-engine-skills-for-claude-code-plugin) | Инструкции для Claude Code о том, как в Unreal Engine задавать правила игры с помощью схем, настраивать вид поверхностей и добавлять эффекты. | Özgür Atilla |
| [Phaser](https://github.com/phaserjs/phaser) | Проверить одно правило игры на простой плоской карте в браузере. | Özgür Atilla |
| [The Forge](https://github.com/ConfettiFX/The-Forge) | Посмотреть, как устроена программа, которая загружает модели и рисует игру на разных устройствах. | Liyana |

## Организация разработки с ИИ

Дадим двум ИИ-помощникам общее дело. Один сделает кнопку, а другой проверит, что одно нажатие строит одну башню.

| Инструмент | Для чего пригодится | Источники |
| --- | --- | --- |
| [Awesome GameDev Agent Skills](https://github.com/gamedev-skills/awesome-gamedev-agent-skills) | Найти готовые инструкции для ИИ под конкретную задачу и программу для создания игр. | Özgür Atilla |
| [Claude Code Game Studios](https://github.com/Donchitos/Claude-Code-Game-Studios) | Посмотреть, как поручить разным помощникам придумать игру, написать код и проверить результат. | Özgür Atilla |
| [Godogen](https://github.com/htdt/godogen) | Проследить путь от выбора программы для создания игры до добавления моделей и звуков. | Özgür Atilla |
| [OhMyGame](https://github.com/WhiteTowerAI/ohmygame) | Посмотреть, как в одном приложении продумать игру, подготовить рисунки, написать код и опубликовать результат. | Özgür Atilla |
| [DSH Game Studio](https://github.com/ZSeven-W/dsh-game-studio) | Сделать пробную игру по короткому описанию и проверить её в браузере. | Özgür Atilla |
| [Universal Modder](https://github.com/rehan-remade/universal-modder) | Посмотреть, как делают дополнения для готовых компьютерных игр. | Özgür Atilla |
