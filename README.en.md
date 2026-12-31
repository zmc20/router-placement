# Where should I put my Wi-Fi router?

**[Open the planner](https://zmc20.github.io/router-placement/)** · [中文说明](README.md) · [Download v1.1 for offline use](https://github.com/zmc20/router-placement/archive/refs/tags/v1.1.zip)

Would moving the router help your bedroom more than adding another access point? Compare both on a floor plan before you move any equipment. The planner opens with a three-bedroom apartment. You can try it without signing in or providing a file.

## Try the sample

The interface is in Chinese. These labels match the controls in the demo.

1. Select **自动选址** above the map to search for a better location. The blue Wi-Fi marker is the router.
2. Switch between **原位置** (current position) and **方案 1** (first suggestion). Watch the bedroom in the upper left. Warmer colors indicate weaker signal. A reading closer to zero in dBm means stronger reception.
3. Select **应用此方案** to apply the suggestion or **保留原状** to keep the original. You can also drag the marker to a spot that has power and enough space.

[![Router placement demo showing the original and suggested heatmaps, then applying the suggestion](示例/placement.gif)](https://zmc20.github.io/router-placement/)

In this example, the predicted signal by the bed changes from −74 to −55 dBm. At 5 GHz, the share of floor area reaching −67 dBm rises from **72.5% to 95.2%**. These are simulated results for this apartment. [See both maps side by side](示例/三室一厅-摆放对比.png).

## Use your own floor plan

| Chinese control | What to do |
| --- | --- |
| 上传平面图 / 导入户型图 | Choose a PNG, JPEG or WebP image. Tap the two ends of a known length and enter the distance in meters. You can practice with the [sample plan](示例/可导入的户型图-12米乘8米.png) and its 10 m scale bar. |
| 使用这张底图 | Check the proposed walls, openings and furniture. Correct missing walls or false detections. A thick line alone cannot establish a wall's material or structural role. |
| 确认并在原图放路由器 | Tap the actual position of your router. You can skip this and search from a temporary spot. |
| 点图指定能放的位置 | Select only plausible spots, such as a shelf or desk near power. Compare them with **只比较选中位置**. |
| 查信号 | Tap a bed or desk to see estimated reception and losses along the path. |
| 添加第二台路由器 | Compare a wired access point with a wireless extender. Check the connection back to the main router. |
| 保存 / 导入 | Download a project as JSON and reopen it later. On smaller screens, look in the menu at the top. |

You can model up to six floors and eight devices. Check the floor alignment and compare 2.4, 5 and 6 GHz separately. Confirm that a proposed spot has ventilation and does not block a door or walkway.

## Optional accuracy checks

Turn on **增强模拟** next to the search button to estimate diffraction near open doorways and see how the recommendation holds up if the router shifts by up to 25 cm. Narrow shelves allow smaller movements. You can use this mode without collecting any readings.

For calibration, place the router at its real position, match your phone's band and access point, then select **实测 → 跟着测信号**. Enter the signal readings from your phone in dBm. The default walk suggests four calibration locations and two independent checks when space allows. After moving the router, return to the same locations and compare readings.

Coverage means the estimated share of floor area above the chosen signal threshold. Actual speed, congestion and roaming depend on conditions outside this model. Check important rooms in person.

## Privacy and offline use

The live site loads the app from GitHub Pages. The app processes floor plans and readings in your browser. It does not upload them. Saving a local draft is optional. A downloaded project may contain the image, device coordinates and measurements, so review it before sharing.

To work without a network connection, extract the ZIP and open **路由器放哪儿 v1.1.html** in Chrome or Edge. That one file contains the app. To share just the tool, send the [live link](https://zmc20.github.io/router-placement/).

## Build and test

From the repository root with Node.js 22, run the following commands. The build and regular tests only need Node's standard library.

```sh
node build.cjs
node build.cjs --check
node --test tests/*.cjs
```

Run `node tools/pages.cjs` to prepare the static site under `tmp/pages/`. The optional `node tests/pages.js` check uses Playwright and Chromium to compare the public page with the local build and exercise the planner on desktop and touch viewports. The [model notes](模型说明.md), [measurement guide](实测方法.md) and [test results](验收记录.md) are in Chinese.
