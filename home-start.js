// In the head of the home page, before anything is drawn: hides the steps that
// home.js is about to draw. If home.js never arrives, they show after all.
document.documentElement.classList.add('starting');
setTimeout(function () { if (!window.homeReady) document.documentElement.classList.remove('starting'); }, 2500);
