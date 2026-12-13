# Каталог инструментов

[Посты авторов](../../IDEAS.md#находки) · [Мир и освещение](world.md) · [Анимация](animation.md)

Для «Горных башен» отправная точка — Three.js, WebGL 2 и автономный [файл игры](../../README.md#запуск). Сначала выбрать одну задачу и проверить идею на одной сцене. Инструменты для других движков пригодятся для изучения приёмов или отдельных прототипов.

Каждый репозиторий указан один раз. В последнем столбце перечислены авторы постов. В подборке Liyana адреса обрезаны, полные ссылки восстановлены по названию проекта и владельцу. Новые инструменты в игре не тестировались.

- **Сцена** — [браузер](#игра-в-браузере), [рельеф](#рельеф-и-графика), [физика и маршруты](#физика-и-маршруты).
- **Оформление** — [анимация интерфейса](#анимация-и-интерфейс), [частицы и звук](#частицы-и-звук), [модели](#модели-и-движение), [ролики и 2D](#ролики-и-двухмерная-графика).
- **Разработка** — [другие движки](#другие-движки-и-редакторы), [работа с ИИ](#организация-разработки-с-ии).

## Игра в браузере

| Инструмент | Для чего пригодится | Источники |
| --- | --- | --- |
| [Three.js](https://github.com/mrdoob/three.js) | Уже используется для камеры, света, моделей, материалов и анимации. | Özgür Atilla, plus |
| [Three.js Game Skills](https://github.com/majidmanzarpour/threejs-game-skills) | Примеры заданий для ИИ по сборке игровой сцены, интерфейсу и проверке результата. | Özgür Atilla |
| [Playwright](https://github.com/microsoft/playwright) | Автоматизировать [первую волну](../../IDEAS.md#проверка-первой-волны), сравнивать кадры и собирать ошибки браузера. | Özgür Atilla |
| [meshoptimizer](https://github.com/zeux/meshoptimizer) | Упрощать сложные модели для дальнего плана, упорядочивать и сжимать геометрию перед загрузкой. | Liyana |

## Рельеф и графика

| Инструмент | Для чего пригодится | Источники |
| --- | --- | --- |
| [3D Game Shaders for Beginners](https://github.com/lettier/3d-game-shaders-for-beginners) | Исходники Дэвида Леттье. [Разбор по эффектам](world.md#как-выбирать-эффекты) и главы о воде, тумане и контурах. | Yarry |
| [FastNoise2](https://github.com/Auburn/FastNoise2) | Собирать рельеф из нескольких видов шума и оценивать форму склонов в редакторе. | Liyana |
| [Material Maker](https://github.com/RodZill4/material-maker) | Собирать материалы камня, травы и мха из соединённых операций, рисовать по поверхности модели. | Liyana |
| [Terrain3D](https://github.com/TokisanGames/Terrain3D) | Изучить, как в Godot соединяют участки рельефа, карты высот и растительность разной детализации. | Liyana |
| [Voxel Tools for Godot](https://github.com/Zylann/godot_voxel) | Объёмный грунт для пещер, нависающих скал и изменяемого ландшафта. | Liyana |

## Анимация и интерфейс

| Инструмент | Для чего пригодится | Источники |
| --- | --- | --- |
| [Anime.js](https://github.com/juliangarnier/anime) | Задать порядок и задержки появления частей постройки. | plus |
| [Motion](https://github.com/motiondivision/motion) | Сгладить смену положения и размера карточек при выборе башни. | plus |
| [React Spring](https://github.com/pmndrs/react-spring) | Посмотреть, как масса, жёсткость и затухание меняют характер движения в React. | plus |
| [mo.js](https://github.com/mojs/mojs) | Собрать короткий акцент из расходящихся геометрических фигур. | plus |
| [Flubber](https://github.com/veltman/flubber) | Плавно превратить один контур значка в другой. | plus |
| [KUTE.js](https://github.com/thednp/kute.js) | Анимировать линии и формы векторных изображений SVG. | plus |
| [AnimXYZ](https://github.com/ingram-projects/animxyz) | Согласовать появление нескольких элементов интерфейса средствами CSS. | plus |
| [Lottie Web](https://github.com/airbnb/lottie-web) | Проигрывать подготовленные векторные анимации в браузере. | plus |
| [Rive Runtime](https://github.com/rive-app/rive-runtime) | Связать состояния интерактивного значка с наведением, нажатием и ожиданием. | plus |

## Частицы и звук

| Инструмент | Для чего пригодится | Источники |
| --- | --- | --- |
| [tsParticles](https://github.com/tsparticles/tsparticles) | Подобрать разлёт и время жизни частиц пыли или искр в браузере. | plus |
| [Effekseer](https://github.com/effekseer/Effekseer) | Собрать эффект в редакторе частиц, изучить его в движении или вывести последовательность кадров. | Liyana |
| [pixelfx](https://github.com/patch-gg/pixelfx) | Короткие примеры пиксельных эффектов, созданных кодом. | Özgür Atilla |
| [ACE-Step 1.5](https://github.com/ACE-Music/ACE-Step-1.5) | Получить варианты музыкальных тем для карты и проверить стык при повторе. | Özgür Atilla |
| [ElevenLabs](https://elevenlabs.io/mcp) | В примерах авторов — работа с озвучкой, музыкой и звуковыми эффектами. | Kimo, KANA |

## Модели и движение

| Инструмент | Для чего пригодится | Источники |
| --- | --- | --- |
| [Blender](https://github.com/blender/blender) | Подготовить и [проверить модель с анимацией](animation.md#если-понадобится-модель-из-blender). Настроить [параллакс на каменной стене](world.md#параллакс-на-каменной-стене). | plus, Atomic |
| [MCP for Blender](https://github.com/ahujasid/mcp-for-blender) | Дать ИИ доступ к открытой сцене через MCP — протокол подключения внешних инструментов. | Özgür Atilla, Kensei |
| [Blender Skills · arjun988](https://github.com/arjun988/blender-skills) | Набор инструкций по созданию игровых объектов от грубой формы до экспорта. | Özgür Atilla, Kensei |
| [Blender Skills · EL4CTEO](https://github.com/EL4CTEO/blender-skills) | Отдельная подборка инструкций по развёртке текстур, настройке скелета и проверке моделей. | Kensei |
| [trimesh](https://github.com/mikedh/trimesh) | Из Python измерить модель, обнаружить незамкнутые края и отдельные фрагменты. | Kensei |
| [DreamUV](https://github.com/leukbaars/DreamUV) | Выровнять и масштабировать размещение текстуры прямо на модели. | Kensei |
| [BakeLab 2](https://github.com/specoolar/Blender-BakeLab2) | Перенести свойства сложного материала в изображения для более простой модели. | Kensei |
| [GameRig](https://github.com/Arminando/GameRig) | Подготовить скелет персонажа для анимации в движке. | Kensei |
| [Animation Retargeting](https://github.com/Mwni/blender-animation-retargeting) | Перенести движение с одного скелета на другой в Blender. | Kensei |
| [ozz-animation](https://github.com/guillaumeblanc/ozz-animation) | Изучить хранение, воспроизведение и смешивание анимаций скелета в собственном движке. | Liyana |
| [glTF Blender I/O](https://github.com/KhronosGroup/glTF-Blender-IO) | Передать модель и анимацию между Blender и веб-приложением в glTF или GLB. | Kensei |
| [Game Asset Creation Toolset](https://github.com/mrven/Blender-Asset-Creation-Toolset) | Подготовить развёртки и выгрузить сразу несколько объектов. | Kensei |
| [Blender for Unreal Engine](https://github.com/xavier150/Blender-For-UnrealEngine-Addons) | Перенести модели, скелеты и анимации в Unreal Engine. | Kensei |
| [Blender to Unity FBX Exporter](https://github.com/EdyJ/blender-to-unity-fbx-exporter) | Согласовать поворот и масштаб при экспорте из Blender в Unity. | Kensei |

## Ролики и двухмерная графика

| Инструмент | Для чего пригодится | Источники |
| --- | --- | --- |
| [Remotion Skills](https://github.com/remotion-dev/skills) | Инструкции для создания роликов из компонентов React. | plus |
| [Motion Canvas](https://github.com/motion-canvas/motion-canvas) | Синхронизировать подписи, схемы и движение в объясняющем ролике. | plus |
| [Manim](https://github.com/ManimCommunity/manim) | Показать математическую идею, например построение арки по кривой. | plus |
| [Inochi2D](https://github.com/Inochi2D/inochi2d) | Оживить плоского персонажа деформацией частей рисунка. | plus |
| [OpenToonz](https://github.com/opentoonz/opentoonz) | Сделать рисованную покадровую анимацию. | plus |
| [Synfig](https://github.com/synfig/synfig) | Получить промежуточные кадры между ключевыми позами векторного рисунка. | plus |
| [SpriteCook](https://spritecook.ai/agents) | Создать согласованные наборы пиксельных объектов и элементов карты. [Пояснение автора о графике и звуке](https://x.com/asynkimo/status/2127706282463199643). | Kimo |
| Nano Banana 3 | Создать анимацию [по схеме движения](animation.md#анимация-по-схеме-движения) или [по одному изображению](animation.md#анимация-по-одному-изображению), совместить [кадры и спектрограмму](animation.md#кадры-и-звук-в-одном-изображении), получить из текстуры [карты глубины и нормалей](world.md#параллакс-на-каменной-стене). | Grzegorz Tańczyk, fofr, Atomic |

## Физика и маршруты

| Инструмент | Для чего пригодится | Источники |
| --- | --- | --- |
| [Rapier](https://github.com/dimforge/rapier) | Сравнить поведение столкновений в двухмерной и трёхмерной сцене, в том числе в браузере. | Özgür Atilla |
| [Jolt Physics](https://github.com/jrouwe/JoltPhysics) | Изучить движение твёрдых тел и взаимодействие с поверхностями в 3D. | Liyana |
| [Matter.js](https://github.com/liabru/matter-js) | Быстро проверить падение и отскок объектов в плоской сцене. | plus |
| [Recast Navigation](https://github.com/recastnavigation/recastnavigation) | Строить области для движения и обходить препятствия, если жители смогут свободно ходить по аулу. | Liyana |

## Другие движки и редакторы

| Инструмент | Для чего пригодится | Источники |
| --- | --- | --- |
| [Godot](https://github.com/godotengine/godot) | Изучить процедурную сборку сцен и анимацию в примерах KANA и Kimo. | Özgür Atilla, plus, Kimo, KANA |
| [Godot AI](https://github.com/hi-godot/godot-ai) | Подключить агента к работающему редактору Godot. | Özgür Atilla |
| [Unity MCP](https://github.com/CoplayDev/unity-mcp) | Управлять сценой Unity, скриптами, тестами и сборкой из агента. | Özgür Atilla |
| [Unreal Engine Skills](https://github.com/EpicGames/unreal-engine-skills-for-claude-code-plugin) | Инструкции для Claude Code по работе с визуальной логикой, материалами и эффектами Unreal Engine. | Özgür Atilla |
| [Phaser](https://github.com/phaserjs/phaser) | Проверить отдельную игровую механику в двухмерном браузерном прототипе. | Özgür Atilla |
| [The Forge](https://github.com/ConfettiFX/The-Forge) | Изучить устройство собственного графического движка, загрузку ресурсов и отрисовку на разных платформах. | Liyana |

## Организация разработки с ИИ

| Инструмент | Для чего пригодится | Источники |
| --- | --- | --- |
| [Awesome GameDev Agent Skills](https://github.com/gamedev-skills/awesome-gamedev-agent-skills) | Искать готовые инструкции под конкретный движок и задачу. | Özgür Atilla |
| [Claude Code Game Studios](https://github.com/Donchitos/Claude-Code-Game-Studios) | Посмотреть, как разделить работу над дизайном, реализацией и проверкой между ролями. | Özgür Atilla |
| [Godogen](https://github.com/htdt/godogen) | Изучить последовательность от выбора движка до наполнения сцены моделями и звуком. | Özgür Atilla |
| [OhMyGame](https://github.com/WhiteTowerAI/ohmygame) | Посмотреть, как объединить проектирование, подготовку графики, код и публикацию в одном приложении. | Özgür Atilla |
| [DSH Game Studio](https://github.com/ZSeven-W/dsh-game-studio) | Сделать небольшой прототип из описания и проверить его в браузере. | Özgür Atilla |
| [Universal Modder](https://github.com/rehan-remade/universal-modder) | Пример работы с модификациями существующих игр для ПК. | Özgür Atilla |
