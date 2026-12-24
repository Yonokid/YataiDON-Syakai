<script setup lang="ts">
const CONTROLLER = 'Yonokid'
const COUNTRY = 'United States'
const CONTACT = 'webmaster2@tjadataba.se'
const UPDATED = '2026-11-28'
</script>

<template>
  <article class="card flex w-full max-w-2xl flex-col gap-3 self-start p-6 text-sm [&_h2]:mt-2 [&_h2]:font-semibold [&_ul]:list-disc [&_ul]:pl-5">
    <h1 class="text-lg font-semibold">Privacy notice</h1>
    <p class="muted">Last updated {{ UPDATED }}</p>
    <p>
      YataiDON's online service (this website, the game's online play and the Discord bot) is run by
      {{ CONTROLLER }}, {{ COUNTRY }}, the data controller. Contact: {{ CONTACT }}.
    </p>

    <h2>What is stored</h2>
    <ul>
      <li>Account: access code, player name, title, appearance, settings, favorites and unlocks.</li>
      <li>If you register with an IC card: an access code derived from the card's identifier (IDm).</li>
      <li>Play history: scores, dan and battle results, replays, and play times.</li>
      <li>Who you follow on other players' profiles, which others see as follower counts and your name in their lists.</li>
      <li>If you link Discord: your Discord user ID.</li>
      <li>Technical data: IP address, game version and request details.</li>
    </ul>

    <h2>Why, and on what legal basis</h2>
    <ul>
      <li>Providing your account, scores, rewards and online play: performance of a contract.</li>
      <li>
        Anti-cheat, abuse prevention, security logs and public leaderboards: our legitimate interests in a
        fair and secure service. You can object, and you can hide yourself from public pages on your user page.
      </li>
    </ul>

    <h2>Who can see it</h2>
    <ul>
      <li>
        Anyone: your player name, appearance, best scores and replays, unless you hide them. Online battle
        opponents see your name and appearance either way.
      </li>
      <li>OVHcloud, which hosts the server in the United States.</li>
      <li>
        Discord (which may process data outside the EU): new player names and scores flagged for review are
        posted to our server; linked accounts get dan roles and can be queried with bot commands;
        the "forgot access code" form posts the player name and Discord name you enter.
      </li>
    </ul>
    <p>Data is not sold or used for advertising. This site uses no tracking cookies or analytics.</p>
    <p>
      Your browser keeps your song language, and your access code only if you tick "remember me". Both stay on
      your device.
    </p>

    <h2>How long</h2>
    <ul>
      <li>Request and server logs: 30 days.</li>
      <li>Backups: 7 days on the server, 30 days offline.</li>
      <li>Account and play history: until you delete your account.</li>
    </ul>

    <h2>Your rights</h2>
    <p>
      You can access, correct, export, erase, restrict or object to the processing of your data. Your user page
      lets you rename yourself, hide from public pages, download your data and delete your account. For
      anything else, including removal of Discord posts or roles, contact us. You may also complain to your
      data protection supervisory authority.
    </p>
  </article>
</template>
