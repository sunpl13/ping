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
