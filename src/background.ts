import browser from "webextension-polyfill";

async function handleActionClick() {
    let queryOptions = { currentWindow: true, active: true };
    let [tab] = await browser.tabs.query(queryOptions);

    const [execResult] = await browser.scripting
        .executeScript({
            target: { tabId: tab.id ?? 0 },
            func: toggleClass,
        });

    const newIconPath = execResult?.result ? {
        16: "icons/gray/logo_16_gray.png",
        32: "icons/gray/logo_32_gray.png",
        48: "icons/gray/logo_48_gray.png",
        128: "icons/gray/logo_128_gray.png",
        512: "icons/gray/logo_512_gray.png"
    } : {
        16: "icons/color/logo_16.png",
        32: "icons/color/logo_32.png",
        48: "icons/color/logo_48.png",
        128: "icons/color/logo_128.png",
        512: "icons/color/logo_512.png"
    };

    await browser.action.setIcon({
        path: newIconPath,
        tabId: tab.id
    });
}

function toggleClass() {
    return document.getElementById("side-nav")?.classList.toggle("TRBG-show");
}

browser.action.onClicked.addListener(handleActionClick);