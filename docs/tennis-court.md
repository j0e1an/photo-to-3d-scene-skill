# An Olympic tennis court

[Back to the main page](../README.md)

![A clay tennis court with full stands, seen from five places](sheet-tennis.jpg)

Qwen 3.8 Flash Next was asked for an Olympic-standard tennis court like those of recent Games, built with [Sculta](https://www.npmjs.com/package/sculta-3d). It chose the photograph, looked up the official sizes, planned the stadium and built it, without corrections along the way. It is walkable, holds about 9,000 seats, and ran at 60 frames per second on an Apple M5 Max.

The first walkable version was online after about one hour, and these pictures show the scene after about two. The language model ran on a computer with two RTX 5090 graphics cards, the image model on a Mac in the same network. Neither is required: another setup only takes a different amount of time, any capable coding agent can use the skill, and without an image server the commands print the prompts for an image tool of your choice.

These are unretouched captures of unfinished work. Space and proportions are its strong side. Materials, light and fine details are not photographic yet, and they are what the skill is being improved on next. The block-shaped people come from this version too: the skill has since learned to add realistic ones (`npm run people`). This is an unofficial demonstration, not affiliated with or endorsed by the Olympic Games, Roland-Garros or any player.
