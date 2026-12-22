// Shared between the offline game and the public store links.
export const contact = 'contact@eateverything.app'
export const pages = {
  privacy: ['Privacy Policy', [
    ['Your game', 'Eat Everything is published by Anas Lakhani. Play without signing in. There are no ads, in-app purchases, chat or player profiles. The installed iPhone game works offline. Children should ask a parent or guardian before sharing anything or contacting us.'],
    ['On your device', 'Progress, XP, badges, character choices, sound and sharing settings stay in the app or browser on this device. We do not run a cloud save service. Deleting the app or clearing this site’s browser data removes the local save.'],
    ['Optional game counts', 'These options apply only to builds with a receiver configured. The open-source build has no receiver by default. Sharing starts off. An adult can turn it on in How to play → Privacy. The arithmetic answer stays on the device. We use counts to see which features get used, balance levels and spot problems. Counts cover screens, buttons, steering and dash actions, items eaten, characters, round results, XP, rewards and types of errors. They include the level and whether play is on the web or iPhone.'],
    ['How requests travel', 'Vercel hosts the website and receives optional counts. Like other hosts it processes network information such as IP address, request time and browser information, and may keep service and security logs. Visiting the website makes a request even with sharing off. With sharing on, our server sends counts to PostHog in the US without forwarding your network address or browser headers. Each event gets a fresh random ID. We do not send a stable player or device ID, raw gestures, typed answers, recordings or save files to PostHog. We do not sell personal information or use it for advertising.'],
    ['Your choices', 'Choose How to play → Privacy → Stop sharing to clear waiting counts and prevent new ones. Requests already sent may finish. Counts sent earlier may remain in reports under our service providers’ retention settings. We cannot reliably match them to a specific player. Playing with sharing off gives you the same game.'],
    ['Parents and support', 'We do not ask children for personal details. If you email us, we use your address and message to respond and keep them as needed to handle the request. A parent or guardian can ask about access, correction or deletion, or report information sent by a child. Please avoid sending children’s details. Contact ' + contact + '.'],
  ]],
  terms: ['Terms of Use', [
    ['Playing Eat Everything', 'Anas Lakhani provides Eat Everything for personal entertainment. If you are a child, ask your parent or guardian to read these terms with you. Use the game with their permission. No account or payment is required.'],
    ['Fair play', 'You may play the game for personal use. Please do not disrupt the service or send false activity counts. The MIT license covers use, modification and redistribution of the open-source game. The game and artwork belong to their respective owners. Applicable law and open-source licenses still apply.'],
    ['Progress and rewards', 'XP, badges and unlocked characters are in-game rewards with no cash value. Progress is stored locally. Deleting the app, clearing browser data or switching devices can cause you to lose it.'],
    ['Updates and availability', 'Levels, features and these terms may change. The online game may be interrupted for maintenance. Your rights under applicable consumer law remain in effect. See the Privacy Policy for details about optional game counts.'],
    ['For iPhone players', 'Apple’s standard End User License Agreement governs the license for the iOS app. These game rules do not replace that agreement.'],
    ['Questions', 'A parent or adult player can contact ' + contact + ' for help.'],
  ]],
  support: ['Game Support', [
    ['How do I play?', 'Tap Play and drag to steer. Eat small snacks first. As you grow, try bigger things. Tap Dash with a second finger to catch the final target before time runs out.'],
    ['Where is my progress?', 'Your device saves your progress automatically. Update the app in place to keep your save. Deleting the app or clearing browser data can erase your progress. No sign-in is required.'],
    ['How do I change sharing?', 'If your build supports sharing, open How to play → Privacy. Sharing is off by default. Tap Stop sharing if it is on.'],
    ['Need more help?', 'Parents and adult players can email ' + contact + '. Tell us which level you were playing, what happened and whether you used an iPhone or a browser. Please leave out children’s personal information.'],
  ]],
}
export function pageBody(key) {
  return '<p class="date">Updated December 17, 2026</p>' + pages[key][1]
    .map(([heading, text]) => '<h3>' + heading + '</h3><p>' + text + '</p>').join('')
}
