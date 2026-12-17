// Fictional map geometry shared by the map tab and the arrival thumbnail.
for (const canvas of document.querySelectorAll('.map canvas')) {
  const width = canvas.clientWidth;
  const height = canvas.clientHeight;
  canvas.width = Math.round(width * devicePixelRatio);
  canvas.height = Math.round(height * devicePixelRatio);
  const context = canvas.getContext('2d');
  context.scale(canvas.width / 340, canvas.height / (height < 200 ? 165 : 510));
  if (height < 200) context.translate(0, -126);

  const fill = (color, path) => {
    context.fillStyle = color;
    context.fill(new Path2D(path));
  };
  const stroke = (color, lineWidth, path) => {
    context.strokeStyle = color;
    context.lineWidth = lineWidth;
    context.lineJoin = 'round';
    context.stroke(new Path2D(path));
  };

  fill('#182125', 'M0 0H340V540H0Z');
  fill('#202b2c', 'M0 95L131 28l90 29 26 143-113 67L22 228Z');
  fill('#242d31', 'M180 303l111-59 49 35v171l-118 11Z');
  fill('#20332c', 'M0 270l85-20 38 59-29 81L0 413ZM210 20l130-16v82l-83 20Z');
  fill('#1d3642', 'M294 0l-4 65-24 72 6 70 31 54 20 66 17 21v-68l-19-69-25-26-8-44 30-77L324 0Z');
  stroke('#32474b', 1, 'M294 0l-4 65-24 72 6 70 31 54 20 66 17 21');

  const network = 'M-10 116L114 64l66 10 59 48 101-33 M-8 174l127-58 89 15 48 46 M-8 205l143-53 86 17 30 35 M0 238l142-41 58 11 49 36 M120 18l9 54 9 71 25 124 37 83 11 113 M50 81l14 65 23 74 20 58 37 63 M92 68l12 60 16 67 33 97 M157 81l7 61 19 70 31 62 M0 289l81-22 86 24 41 31 110-45 M0 356l92-21 89 34 158-46 M0 394l69-11 99 32 175-32 M239 242l30 67 16 89 M217 277l33 84 12 91 M65 278l-8 116';
  stroke('#151d20', 5, network);
  stroke('#35414a', 2.8, network);
  const mainRoads = 'M-15 252L119 228l57 38 34 45 30 78 57 123M4 50l100-4 118 35 123 62M-16 332l112-29 81-33 93-44 78-12';
  stroke('#11191c', 10, mainRoads);
  stroke('#596269', 6, mainRoads);
  stroke('#394e48', 1, 'M0 314l69-20 44 29-14 40-50 25M249 43l32 21-16 49');

  context.fillStyle = '#87969b';
  context.font = '10px Noto';
  context.fillText('솔빛길', 38, 113);
  context.fillText('별빛천', 306, 178);
  context.fillText('구름길', 108, 247);
  context.fillText('별빛공원', 24, 320);
}

for (const canvas of document.querySelectorAll('.story-map')) {
  canvas.width = canvas.clientWidth;
  canvas.height = canvas.clientHeight;
  const context = canvas.getContext('2d');
  context.translate(1600, 1400);
  const paint = (path, fill) => {
    context.fillStyle = fill;
    context.fill(new Path2D(path));
  };
  const road = (path, width, color) => {
    context.lineJoin = 'round';
    context.lineWidth = width;
    context.strokeStyle = color;
    context.stroke(new Path2D(path));
  };

  paint('M-1600 320L-610 220 10 385 400 900 -435 1360 -1600 950Z', '#20312b55');
  paint('M310 -1400L780 -260 551 112 145 148 -245 -540 -420 -1400Z', '#25312e55');
  paint('M1610 -1400L1600 -280 2180 156 3300 280 3300 -1400Z', '#29353150');
  paint('M1010 900L1520 760 2300 810 3350 1500 3350 2100 1280 2100Z', '#28362e55');
  const streets = 'M-1600 -275L-445 10 248 216 716 495 900 560 1042 532 1200 501 1300 500 1644 434 2390 470 3200 243 M-870 1350L148 832 610 712 1060 647 1480 758 1910 680 2700 750 3430 690 M-950 -970L15 -623 887 -402 1680 -210 2356 -280 3360 -35 M-891 -524L-88 -208 671 -36 1050 154 1610 220 2170 123 3000 142 M-1370 65L-366 252 157 462 620 629 830 843 1257 1100 2020 1355 M-1150 732L-410 540 165 652 561 873 827 1334 1090 2060 M1910 -1080L1577 -368 1545 64 1437 421 1480 758 1760 1300 2015 2080 M929 -1220L735 -700 829 -338 944 10 1009 274 900 560 997 865 1040 1320 M2540 -980L2140 -499 2050 -54 1940 172 1920 447 1910 680 2100 1120 2470 1930 M-371 -1040L-170 -584 15 -369 54 -119 248 216 208 515 148 832 320 1019 380 1480 M3150 -520L2620 -90 2390 470 2460 728 2790 1220';
  const sideStreets = 'M-890 820L-512 849 4 976 320 1019 565 984 913 1080 M-250 37L-331 239 -415 530 -512 849 M-48 417L-120 588 -230 700 M421 326L381 540 348 746 M574 -458L491 -210 444 88 507 375 M1233 -245L1200 51 1230 175 1194 454 M1705 95L1950 20 2156 24 M1582 988L1809 902 1990 861 2290 898 2650 1030 M2010 584L2470 581 2860 481 M-720 -901L-620 -521 -545 -102 -482 201 M2622 -335L2830 -245 3129 -217 M-890 1032L-310 1120 63 1290 444 1630 M748 881L667 1159 693 1475 M181 135L357 -102 591 -77';
  road(streets, 28, '#131a1d');
  road(streets, 13, '#38474a');
  road(sideStreets, 16, '#141b1e');
  road(sideStreets, 6, '#2e3b3e');
}
