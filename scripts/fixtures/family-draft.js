"use strict";
// This mechanical fixture deliberately does not contain any manuscript.
const words = ["перрон","комната","вокзал","платформа","окно","калитка","выход","рейс","переход","очередь","вход","поезд","фонарь","стрелка","мост","почта","крыльцо","скамья","крыло","буква","цифра","автобус","лес","пруд","павильон","скорость","путь","парк","поворот","шоссе","поле","улица"];
const scenes = words.map((term, i) => "Отметка «" + term + "». " + Array.from({ length: 43 }, (_, j) => words[(i + j*(i+3)) % words.length]).join(" ") + ".");
module.exports = { title:"Поезд на дальнем пути", full_story:scenes.join("\n\n"), moral:"" };
