(function (global) {
  "use strict";

  var THREE = global.THREE;
  var Rules = global.NoraRules;
  var Audio = global.NoraAudio;

  var BOARD_TOP_Y = 0.21;
  var TRAY_POS = { x: 7.15, z: 1.15 };
  var TRAY_TOP_Y = 0.14;
  var DIE_HALF = 0.54;

  var CORNER_DIE_COORDS = [
    { x: -4.96, z: 4.96 },  // 0: Rot
    { x: -4.96, z: -4.96 }, // 1: Gelb
    { x: 4.96, z: -4.96 },  // 2: Grün
    { x: 4.96, z: 4.96 }    // 3: Blau
  ];

  var PLAQUE_COORDS = [
    { x: -3.52, z: 5.04 },  // 0: Rot
    { x: -3.52, z: -5.04 }, // 1: Gelb
    { x: 3.52, z: -5.04 },  // 2: Grün
    { x: 3.52, z: 5.04 }    // 3: Blau
  ];

  var CROWN_COORDS = [
    { x: -2.42, z: 5.04 },  // 0: Rot
    { x: -2.42, z: -5.04 }, // 1: Gelb
    { x: 2.42, z: -5.04 },  // 2: Grün
    { x: 2.42, z: 5.04 }    // 3: Blau
  ];

  var DIE_STYLES = [
    { base: "#BF3F32", grain: "#9E2F24", pip: "#FFFDF7", sixRing: "#F5D06B" }, // Rot
    { base: "#DBA028", grain: "#B88116", pip: "#261F18", sixRing: "#8E4412" }, // Gelb
    { base: "#3B825F", grain: "#2B6649", pip: "#FFFDF7", sixRing: "#F5D06B" }, // Grün
    { base: "#386996", grain: "#295178", pip: "#FFFDF7", sixRing: "#F5D06B" }  // Blau
  ];

  var HOME_ISLAND_COLORS = ["#EBD0C8", "#F1E3C2", "#CFE2D5", "#CEDCE8"];

  // BoxGeometry face order: +X(3), -X(4), +Y(1), -Y(6), +Z(2), -Z(5)
  var DIE_FACE_VALUES = [3, 4, 1, 6, 2, 5];
  var DIE_TARGET_ROT = {
    1: { x: 0, z: 0 },
    2: { x: -Math.PI / 2, z: 0 },
    3: { x: 0, z: Math.PI / 2 },
    4: { x: 0, z: -Math.PI / 2 },
    5: { x: Math.PI / 2, z: 0 },
    6: { x: Math.PI, z: 0 }
  };

  function createStarShape(outerR, innerR) {
    var shape = new THREE.Shape();
    var pts = 5;
    for (var i = 0; i < pts * 2; i++) {
      var r = i % 2 === 0 ? outerR : innerR;
      var a = (i * Math.PI) / pts - Math.PI / 2;
      var x = Math.cos(a) * r;
      var y = Math.sin(a) * r;
      if (i === 0) shape.moveTo(x, y);
      else shape.lineTo(x, y);
    }
    shape.closePath();
    return shape;
  }

  function createArrowShape() {
    var shape = new THREE.Shape();
    shape.moveTo(0, 0.16);
    shape.lineTo(0.15, -0.10);
    shape.lineTo(0.055, -0.06);
    shape.lineTo(0.055, -0.16);
    shape.lineTo(-0.055, -0.16);
    shape.lineTo(-0.055, -0.06);
    shape.lineTo(-0.15, -0.10);
    shape.closePath();
    return shape;
  }

  function createRoundedBoxGeometry(size, bevel, segs) {
    var geo = new THREE.BoxGeometry(size, size, size, segs, segs, segs);
    var pos = geo.attributes.position;
    var norm = geo.attributes.normal;
    var inner = size / 2 - bevel;

    for (var i = 0; i < pos.count; i++) {
      var x = pos.getX(i);
      var y = pos.getY(i);
      var z = pos.getZ(i);

      var cx = Math.max(-inner, Math.min(inner, x));
      var cy = Math.max(-inner, Math.min(inner, y));
      var cz = Math.max(-inner, Math.min(inner, z));

      var dx = x - cx;
      var dy = y - cy;
      var dz = z - cz;
      var len = Math.sqrt(dx * dx + dy * dy + dz * dz);

      if (len > 1e-5) {
        var nx = dx / len;
        var ny = dy / len;
        var nz = dz / len;
        pos.setXYZ(i, cx + nx * bevel, cy + ny * bevel, cz + nz * bevel);
        norm.setXYZ(i, nx, ny, nz);
      }
    }
    pos.needsUpdate = true;
    norm.needsUpdate = true;
    return geo;
  }

  function createDieFaceTexture(pips, playerIndex) {
    var style = DIE_STYLES[playerIndex] || DIE_STYLES[0];
    var canvas = document.createElement("canvas");
    canvas.width = 256;
    canvas.height = 256;
    var ctx = canvas.getContext("2d");

    // Stained wood base
    ctx.fillStyle = style.base;
    ctx.fillRect(0, 0, 256, 256);

    // Subtle procedural wood grain streaks
    ctx.strokeStyle = style.grain;
    ctx.globalAlpha = 0.22;
    for (var g = 0; g < 26; g++) {
      ctx.lineWidth = 2 + (g % 3);
      var gy = (g / 26) * 256;
      ctx.beginPath();
      ctx.moveTo(0, gy);
      ctx.bezierCurveTo(85, gy + ((g % 2) ? 6 : -6), 170, gy + ((g % 3) ? -5 : 5), 256, gy);
      ctx.stroke();
    }
    ctx.globalAlpha = 1.0;

    // Soft rounded highlight edge
    ctx.strokeStyle = "rgba(255, 250, 240, 0.22)";
    ctx.lineWidth = 10;
    ctx.strokeRect(10, 10, 236, 236);

    // Subtle golden ring accent for 6
    if (pips === 6) {
      ctx.strokeStyle = style.sixRing;
      ctx.globalAlpha = 0.55;
      ctx.lineWidth = 4;
      ctx.strokeRect(24, 24, 208, 208);
      ctx.globalAlpha = 1.0;
    }

    var coords = {
      1: [[0.5, 0.5]],
      2: [[0.28, 0.28], [0.72, 0.72]],
      3: [[0.28, 0.28], [0.5, 0.5], [0.72, 0.72]],
      4: [[0.28, 0.28], [0.72, 0.28], [0.28, 0.72], [0.72, 0.72]],
      5: [[0.28, 0.28], [0.72, 0.28], [0.5, 0.5], [0.28, 0.72], [0.72, 0.72]],
      6: [[0.29, 0.24], [0.71, 0.24], [0.29, 0.5], [0.71, 0.5], [0.29, 0.76], [0.71, 0.76]]
    }[pips];

    for (var i = 0; i < coords.length; i++) {
      var cx = coords[i][0] * 256;
      var cy = coords[i][1] * 256;
      var r = pips === 1 ? 28 : 21;

      // Recessed shadow
      ctx.beginPath();
      ctx.arc(cx, cy - 2, r + 1.5, 0, Math.PI * 2);
      ctx.fillStyle = "rgba(20, 14, 10, 0.28)";
      ctx.fill();

      // Pip fill
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.fillStyle = style.pip;
      ctx.fill();
    }

    var tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;
    return tex;
  }

  function createWoodStainTexture(hexColor) {
    var canvas = document.createElement("canvas");
    canvas.width = 128;
    canvas.height = 128;
    var ctx = canvas.getContext("2d");

    ctx.fillStyle = hexColor;
    ctx.fillRect(0, 0, 128, 128);

    // Fine vertical wood-stain grain
    ctx.strokeStyle = "rgba(255, 245, 225, 0.14)";
    for (var i = 0; i < 24; i++) {
      ctx.lineWidth = 1.5 + (i % 2);
      var x = (i / 24) * 128;
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.bezierCurveTo(x + 3, 42, x - 3, 86, x, 128);
      ctx.stroke();
    }
    ctx.strokeStyle = "rgba(25, 16, 10, 0.10)";
    for (var j = 0; j < 18; j++) {
      ctx.lineWidth = 1;
      var x2 = ((j + 0.5) / 18) * 128;
      ctx.beginPath();
      ctx.moveTo(x2, 0);
      ctx.lineTo(x2 + ((j % 2) ? 2 : -2), 128);
      ctx.stroke();
    }

    var tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  function createDappledSunlightTexture() {
    var canvas = document.createElement("canvas");
    canvas.width = 512;
    canvas.height = 512;
    var ctx = canvas.getContext("2d");
    ctx.clearRect(0, 0, 512, 512);

    ctx.save();
    if ("filter" in ctx) {
      ctx.filter = "blur(18px)";
    }
    ctx.fillStyle = "rgba(52, 36, 20, 0.095)";

    // Soft diagonal window-mullion bands
    ctx.translate(256, 256);
    ctx.rotate(-0.42);
    ctx.fillRect(-380, -230, 760, 28);
    ctx.fillRect(-380, 175, 760, 32);
    ctx.fillRect(-235, -360, 26, 720);
    ctx.fillRect(215, -360, 28, 720);

    // Subtle organic leaf shadows around the outer edges
    var leaves = [
      [-210, -185, 62], [-155, -210, 44], [195, -195, 58],
      [230, -135, 42], [-220, 170, 52], [205, 185, 56]
    ];
    for (var i = 0; i < leaves.length; i++) {
      ctx.beginPath();
      ctx.arc(leaves[i][0], leaves[i][1], leaves[i][2], 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    var tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  function drawPlaqueTexture(canvas, name, colorHex, faceText) {
    var ctx = canvas.getContext("2d");
    var w = canvas.width;
    var h = canvas.height;

    // Warm brushed maple/brass plaque
    ctx.fillStyle = "#F5ECE0";
    ctx.fillRect(0, 0, w, h);

    ctx.strokeStyle = "rgba(138, 112, 82, 0.42)";
    ctx.lineWidth = 8;
    ctx.strokeRect(6, 6, w - 12, h - 12);

    // Color dot on left
    ctx.beginPath();
    ctx.arc(48, h / 2, 18, 0, Math.PI * 2);
    ctx.fillStyle = colorHex;
    ctx.fill();

    // Player name + optional bot face
    var label = name + (faceText ? "  " + faceText : "");
    ctx.fillStyle = "#241E19";
    ctx.font = "600 48px -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif";
    ctx.textBaseline = "middle";
    ctx.textAlign = "left";
    ctx.fillText(label, 84, h / 2 + 2, w - 104);
  }

  function createPawnGeometry() {
    var points = [
      new THREE.Vector2(0.00, 0.00),
      new THREE.Vector2(0.32, 0.00),
      new THREE.Vector2(0.33, 0.06),
      new THREE.Vector2(0.30, 0.13),
      new THREE.Vector2(0.22, 0.20),
      new THREE.Vector2(0.15, 0.42),
      new THREE.Vector2(0.12, 0.58),
      new THREE.Vector2(0.20, 0.63),
      new THREE.Vector2(0.15, 0.67),
      new THREE.Vector2(0.22, 0.76),
      new THREE.Vector2(0.23, 0.87),
      new THREE.Vector2(0.17, 0.97),
      new THREE.Vector2(0.08, 1.03),
      new THREE.Vector2(0.00, 1.04)
    ];
    return new THREE.LatheGeometry(points, 28);
  }

  function NoraSceneController(canvas, callbacks) {
    this.canvas = canvas;
    this.callbacks = callbacks || {};

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color("#ebe4d8");

    this.camera = new THREE.PerspectiveCamera(36, 1, 0.1, 100);
    this.renderer = new THREE.WebGLRenderer({
      canvas: canvas,
      antialias: true,
      powerPreference: "high-performance"
    });
    this.renderer.setPixelRatio(Math.min(global.devicePixelRatio || 1, 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.06;

    this.raycaster = new THREE.Raycaster();
    this.pointerNDC = new THREE.Vector2();

    this.pawns = [];
    this.pawnHitboxes = [];
    this.goalGlowRings = [[], [], [], []];
    this.namePlaques = [];

    this.playerDice = [];
    this.activeDiePlayer = 0;
    this.dieGroup = null;
    this.dieHitbox = null;
    this.trayGlowRing = null;

    this.winnerCrown = null;
    this.crownOwner = null;

    this.sweetHitboxes = [];
    this.sweetRefs = {};
    this.hoveredSweet = false;

    this.previewGroup = new THREE.Group();
    this.scene.add(this.previewGroup);

    this.targetHitbox = new THREE.Mesh(
      new THREE.CylinderGeometry(0.62, 0.62, 1.1, 16),
      new THREE.MeshBasicMaterial({ visible: false })
    );
    this.targetHitbox.position.set(0, -10, 0);
    this.scene.add(this.targetHitbox);
    this.pinnedMove = null;
    this.hoveredTarget = false;

    this.canRoll = false;
    this.movableMap = {};
    this.hoveredPawnKey = null;
    this.hoveredDie = false;

    this.activeAnimations = [];
    this.dieAnim = null;
    this.clock = new THREE.Clock();

    this._buildLights();
    this._buildTableAndBoard();
    this._buildTabletopSweets();
    this._buildDiceTrayAndDice();
    this._buildPawns();
    this._buildWinnerCrown();
    this._bindEvents();
    this.resize();
    this._animate();
  }

  NoraSceneController.prototype._loadTexture = function (dataUri, repeatX, repeatY) {
    var loader = new THREE.TextureLoader();
    var tex = loader.load(dataUri);
    tex.colorSpace = THREE.SRGBColorSpace;
    if (repeatX && repeatY) {
      tex.wrapS = THREE.RepeatWrapping;
      tex.wrapT = THREE.RepeatWrapping;
      tex.repeat.set(repeatX, repeatY);
    }
    return tex;
  };

  NoraSceneController.prototype._buildLights = function () {
    var hemi = new THREE.HemisphereLight(0xfffaf0, 0xd4c3ab, 1.0);
    this.scene.add(hemi);

    var sun = new THREE.DirectionalLight(0xfff1d6, 2.08);
    sun.position.set(8.5, 16.0, 9.5);
    sun.castShadow = true;
    sun.shadow.mapSize.width = 2048;
    sun.shadow.mapSize.height = 2048;
    sun.shadow.camera.near = 2;
    sun.shadow.camera.far = 38;
    sun.shadow.camera.left = -12.5;
    sun.shadow.camera.right = 12.5;
    sun.shadow.camera.top = 11.5;
    sun.shadow.camera.bottom = -11.5;
    sun.shadow.bias = -0.0005;
    this.scene.add(sun);

    var fill = new THREE.DirectionalLight(0xeef4ff, 0.45);
    fill.position.set(-9, 8, -7);
    this.scene.add(fill);
  };

  NoraSceneController.prototype._buildTableAndBoard = function () {
    var textures = global.TABLETOP_TEXTURES || {};
    var oakTex = textures.PALE_WHITE_OAK_DATA_URI
      ? this._loadTexture(textures.PALE_WHITE_OAK_DATA_URI, 3, 3)
      : null;
    var beechTex = textures.BEECH_WOOD_DATA_URI
      ? this._loadTexture(textures.BEECH_WOOD_DATA_URI, 1, 1)
      : null;

    // Tabletop plane
    var tableMat = new THREE.MeshStandardMaterial({
      map: oakTex,
      color: oakTex ? 0xf5efe4 : 0xe4d7c3,
      roughness: 0.72,
      metalness: 0.02
    });
    var table = new THREE.Mesh(new THREE.PlaneGeometry(54, 42), tableMat);
    table.rotation.x = -Math.PI / 2;
    table.position.y = -0.08;
    table.receiveShadow = true;
    this.scene.add(table);

    // Dappled afternoon window light gobo overlay over oak table
    var goboPlane = new THREE.Mesh(
      new THREE.PlaneGeometry(34, 24),
      new THREE.MeshBasicMaterial({
        map: createDappledSunlightTexture(),
        transparent: true,
        depthWrite: false
      })
    );
    goboPlane.rotation.x = -Math.PI / 2;
    goboPlane.position.set(0.5, -0.074, 0);
    this.scene.add(goboPlane);

    // Lower dark-oak bevel frame
    var frameMat = new THREE.MeshStandardMaterial({
      color: 0xb99a74,
      roughness: 0.65,
      metalness: 0.04
    });
    var frame = new THREE.Mesh(new THREE.BoxGeometry(11.35, 0.22, 11.35), frameMat);
    frame.position.set(0, 0.03, 0);
    frame.castShadow = true;
    frame.receiveShadow = true;
    this.scene.add(frame);

    // Main beechwood board slab
    var boardMat = new THREE.MeshStandardMaterial({
      map: beechTex,
      color: beechTex ? 0xfbf4e8 : 0xe9d4b5,
      roughness: 0.56,
      metalness: 0.02
    });
    var board = new THREE.Mesh(new THREE.BoxGeometry(10.9, 0.24, 10.9), boardMat);
    board.position.set(0, 0.09, 0);
    board.castShadow = true;
    board.receiveShadow = true;
    this.scene.add(board);

    // Subtle engraved track connector lines
    var lineMat = new THREE.MeshStandardMaterial({
      color: 0xa48866,
      roughness: 0.75
    });
    var track = Rules.TRACK_COORDS;
    for (var i = 0; i < track.length; i++) {
      var a = track[i];
      var b = track[(i + 1) % track.length];
      var dx = b.x - a.x;
      var dz = b.z - a.z;
      var len = Math.sqrt(dx * dx + dz * dz);
      var seg = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.012, len), lineMat);
      seg.position.set((a.x + b.x) / 2, BOARD_TOP_Y + 0.002, (a.z + b.z) / 2);
      seg.rotation.y = Math.atan2(dx, dz);
      seg.receiveShadow = true;
      this.scene.add(seg);
    }

    // Center decorative wooden rosette
    var centerDisc = new THREE.Mesh(
      new THREE.CylinderGeometry(0.55, 0.58, 0.025, 32),
      new THREE.MeshStandardMaterial({ color: 0xd6be9c, roughness: 0.6 })
    );
    centerDisc.position.set(0, BOARD_TOP_Y + 0.005, 0);
    centerDisc.receiveShadow = true;
    this.scene.add(centerDisc);

    var centerDot = new THREE.Mesh(
      new THREE.CylinderGeometry(0.18, 0.18, 0.032, 24),
      new THREE.MeshStandardMaterial({ color: 0xb99668, roughness: 0.55 })
    );
    centerDot.position.set(0, BOARD_TOP_Y + 0.008, 0);
    this.scene.add(centerDot);

    // 24 Track Fields
    var neutralMat = new THREE.MeshStandardMaterial({ color: 0xf7f1e5, roughness: 0.52 });
    var safeDiscMat = new THREE.MeshStandardMaterial({ color: 0xf6ebd2, roughness: 0.45 });
    var starGeo = new THREE.ExtrudeGeometry(createStarShape(0.28, 0.12), {
      depth: 0.022,
      bevelEnabled: false
    });
    starGeo.rotateX(-Math.PI / 2);
    var starMat = new THREE.MeshStandardMaterial({
      color: 0xc9963b,
      roughness: 0.35,
      metalness: 0.28
    });

    for (var t = 0; t < track.length; t++) {
      var pt = track[t];
      var isSafe = Rules.isSafeTrackIndex(t);
      var startOwner = Rules.START_INDICES.indexOf(t);

      var disc = new THREE.Mesh(
        new THREE.CylinderGeometry(0.45, 0.47, 0.025, 28),
        isSafe ? safeDiscMat : neutralMat
      );
      disc.position.set(pt.x, BOARD_TOP_Y + 0.006, pt.z);
      disc.receiveShadow = true;
      this.scene.add(disc);

      if (startOwner !== -1) {
        var ring = new THREE.Mesh(
          new THREE.RingGeometry(0.32, 0.43, 28),
          new THREE.MeshStandardMaterial({
            color: Rules.PLAYER_META[startOwner].hex,
            roughness: 0.45,
            side: THREE.DoubleSide
          })
        );
        ring.rotation.x = -Math.PI / 2;
        ring.position.set(pt.x, BOARD_TOP_Y + 0.020, pt.z);
        this.scene.add(ring);
      }

      if (isSafe) {
        var safeRing = new THREE.Mesh(
          new THREE.RingGeometry(0.36, 0.43, 28),
          new THREE.MeshStandardMaterial({
            color: 0xc9963b,
            roughness: 0.4,
            side: THREE.DoubleSide
          })
        );
        safeRing.rotation.x = -Math.PI / 2;
        safeRing.position.set(pt.x, BOARD_TOP_Y + 0.020, pt.z);
        this.scene.add(safeRing);

        var star = new THREE.Mesh(starGeo, starMat);
        star.position.set(pt.x, BOARD_TOP_Y + 0.018, pt.z);
        star.receiveShadow = true;
        this.scene.add(star);
      }
    }

    // Carved Directional Start Arrows & Goal Entry Arrows
    var arrowGeo = new THREE.ExtrudeGeometry(createArrowShape(), {
      depth: 0.016,
      bevelEnabled: false
    });
    arrowGeo.rotateX(Math.PI / 2);

    var startArrowSpecs = [
      { x: -1.4, z: 3.50, rotY: Math.PI },
      { x: -3.50, z: -1.4, rotY: -Math.PI / 2 },
      { x: 1.4, z: -3.50, rotY: 0 },
      { x: 3.50, z: 1.4, rotY: Math.PI / 2 }
    ];
    var goalArrowSpecs = [
      { x: 0.0, z: 3.65, rotY: Math.PI },
      { x: -3.65, z: 0.0, rotY: -Math.PI / 2 },
      { x: 0.0, z: -3.65, rotY: 0 },
      { x: 3.65, z: 0.0, rotY: Math.PI / 2 }
    ];
    var islandCenters = [
      { x: -3.68, z: 3.68 },
      { x: -3.68, z: -3.68 },
      { x: 3.68, z: -3.68 },
      { x: 3.68, z: 3.68 }
    ];

    // 12 Goal Fields, 12 Base Fields, Home Islands, Arrows, Corner Dimples & Name Plaques
    for (var p = 0; p < 4; p++) {
      var pColor = Rules.PLAYER_META[p].hex;
      var ringMat = new THREE.MeshStandardMaterial({
        color: pColor,
        roughness: 0.48,
        side: THREE.DoubleSide
      });
      var arrowMat = new THREE.MeshStandardMaterial({
        color: pColor,
        roughness: 0.45
      });

      // Start & Goal entry arrows
      var sa = startArrowSpecs[p];
      var sArrow = new THREE.Mesh(arrowGeo, arrowMat);
      sArrow.position.set(sa.x, BOARD_TOP_Y + 0.024, sa.z);
      sArrow.rotation.y = sa.rotY;
      this.scene.add(sArrow);

      var ga = goalArrowSpecs[p];
      var gArrow = new THREE.Mesh(arrowGeo, arrowMat);
      gArrow.position.set(ga.x, BOARD_TOP_Y + 0.024, ga.z);
      gArrow.rotation.y = ga.rotY;
      this.scene.add(gArrow);

      // Soft pastel Home Island under corner base
      var isl = islandCenters[p];
      var islandMesh = new THREE.Mesh(
        new THREE.CylinderGeometry(1.18, 1.22, 0.012, 32),
        new THREE.MeshStandardMaterial({
          color: HOME_ISLAND_COLORS[p],
          roughness: 0.72
        })
      );
      islandMesh.position.set(isl.x, BOARD_TOP_Y + 0.002, isl.z);
      islandMesh.receiveShadow = true;
      this.scene.add(islandMesh);

      // Recessed corner dimple for resting player die
      var cd = CORNER_DIE_COORDS[p];
      var dieDimple = new THREE.Mesh(
        new THREE.CylinderGeometry(0.46, 0.48, 0.012, 24),
        new THREE.MeshStandardMaterial({ color: 0xe4d5be, roughness: 0.72 })
      );
      dieDimple.position.set(cd.x, BOARD_TOP_Y + 0.003, cd.z);
      dieDimple.receiveShadow = true;
      this.scene.add(dieDimple);

      // Wooden/Brass Name Plaque
      var plCanvas = document.createElement("canvas");
      plCanvas.width = 512;
      plCanvas.height = 128;
      drawPlaqueTexture(plCanvas, Rules.PLAYER_META[p].defaultName, pColor, "");
      var plTex = new THREE.CanvasTexture(plCanvas);
      plTex.colorSpace = THREE.SRGBColorSpace;
      plTex.anisotropy = 4;

      var sidePlaqueMat = new THREE.MeshStandardMaterial({ color: 0xd4be9c, roughness: 0.55 });
      var topPlaqueMat = new THREE.MeshStandardMaterial({ map: plTex, roughness: 0.45 });
      var plaqueMesh = new THREE.Mesh(
        new THREE.BoxGeometry(1.42, 0.03, 0.36),
        [sidePlaqueMat, sidePlaqueMat, topPlaqueMat, sidePlaqueMat, sidePlaqueMat, sidePlaqueMat]
      );
      var pq = PLAQUE_COORDS[p];
      plaqueMesh.position.set(pq.x, BOARD_TOP_Y + 0.018, pq.z);
      plaqueMesh.castShadow = true;
      plaqueMesh.receiveShadow = true;
      this.scene.add(plaqueMesh);
      this.namePlaques[p] = { mesh: plaqueMesh, canvas: plCanvas, tex: plTex };

      // Goal connector line
      var gArr = Rules.GOAL_COORDS[p];
      var gStart = gArr[0];
      var gEnd = gArr[2];
      var gLen = Math.hypot(gEnd.x - gStart.x, gEnd.z - gStart.z);
      var gLine = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.012, gLen), lineMat);
      gLine.position.set((gStart.x + gEnd.x) / 2, BOARD_TOP_Y + 0.002, (gStart.z + gEnd.z) / 2);
      gLine.rotation.y = Math.atan2(gEnd.x - gStart.x, gEnd.z - gStart.z);
      this.scene.add(gLine);

      for (var g = 0; g < gArr.length; g++) {
        var gp = gArr[g];
        var gDisc = new THREE.Mesh(new THREE.CylinderGeometry(0.39, 0.41, 0.024, 24), neutralMat);
        gDisc.position.set(gp.x, BOARD_TOP_Y + 0.006, gp.z);
        gDisc.receiveShadow = true;
        this.scene.add(gDisc);

        var gRing = new THREE.Mesh(new THREE.RingGeometry(0.25, 0.37, 24), ringMat);
        gRing.rotation.x = -Math.PI / 2;
        gRing.position.set(gp.x, BOARD_TOP_Y + 0.020, gp.z);
        this.scene.add(gRing);

        // Permanent warm glow ring when a pawn occupies this goal slot
        var glowRing = new THREE.Mesh(
          new THREE.RingGeometry(0.35, 0.46, 28),
          new THREE.MeshBasicMaterial({
            color: 0xeab646,
            transparent: true,
            opacity: 0.0,
            side: THREE.DoubleSide
          })
        );
        glowRing.rotation.x = -Math.PI / 2;
        glowRing.position.set(gp.x, BOARD_TOP_Y + 0.024, gp.z);
        this.scene.add(glowRing);
        this.goalGlowRings[p][g] = glowRing;
      }

      var bArr = Rules.BASE_COORDS[p];
      for (var bIdx = 0; bIdx < bArr.length; bIdx++) {
        var bp = bArr[bIdx];
        var bDisc = new THREE.Mesh(new THREE.CylinderGeometry(0.40, 0.42, 0.024, 24), neutralMat);
        bDisc.position.set(bp.x, BOARD_TOP_Y + 0.008, bp.z);
        bDisc.receiveShadow = true;
        this.scene.add(bDisc);

        var bRing = new THREE.Mesh(new THREE.RingGeometry(0.28, 0.38, 24), ringMat);
        bRing.rotation.x = -Math.PI / 2;
        bRing.position.set(bp.x, BOARD_TOP_Y + 0.022, bp.z);
        this.scene.add(bRing);
      }
    }
  };

  NoraSceneController.prototype._buildTabletopSweets = function () {
    var tableY = -0.08;
    var self = this;

    function addMesh(mesh, parent) {
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      (parent || self.scene).add(mesh);
      return mesh;
    }

    function addSweetHitbox(sweetId, parent, radius, height, yOff) {
      var hb = new THREE.Mesh(
        new THREE.CylinderGeometry(radius, radius, height, 14),
        new THREE.MeshBasicMaterial({ visible: false })
      );
      hb.position.y = yOff;
      hb.userData = { sweetId: sweetId };
      parent.add(hb);
      self.sweetHitboxes.push(hb);
    }

    // 1. Ceramic Candy Bowl with pastel-matte Schokolinsen (left of board)
    var bowlGroup = new THREE.Group();
    bowlGroup.position.set(-7.2, tableY, -2.0);
    this.scene.add(bowlGroup);

    var bowlProfile = [
      new THREE.Vector2(0.00, 0.00),
      new THREE.Vector2(0.55, 0.00),
      new THREE.Vector2(0.82, 0.14),
      new THREE.Vector2(1.06, 0.36),
      new THREE.Vector2(1.12, 0.56),
      new THREE.Vector2(1.04, 0.57),
      new THREE.Vector2(0.95, 0.36),
      new THREE.Vector2(0.68, 0.14),
      new THREE.Vector2(0.00, 0.10)
    ];
    var bowlMat = new THREE.MeshStandardMaterial({
      color: 0xf4ede2,
      roughness: 0.48,
      metalness: 0.02
    });
    addMesh(new THREE.Mesh(new THREE.LatheGeometry(bowlProfile, 32), bowlMat), bowlGroup);

    var sweetColors = [0xd95b5b, 0xe6b34b, 0x5ba882, 0x5b8ec4, 0xd984a8, 0xe08b4f];
    var sweetGeo = new THREE.SphereGeometry(0.16, 16, 12);
    sweetGeo.scale(1.0, 0.52, 1.0);

    var linsenOffsets = [
      [0.0, 0.22, 0.0], [-0.34, 0.23, 0.12], [0.32, 0.23, -0.14],
      [-0.14, 0.24, -0.36], [0.22, 0.24, 0.32], [-0.48, 0.27, -0.22],
      [0.48, 0.27, 0.18], [0.05, 0.33, 0.08], [-0.22, 0.34, -0.10],
      [0.24, 0.34, -0.08], [-0.06, 0.35, 0.26], [0.36, 0.30, -0.34],
      [-0.36, 0.30, 0.38], [0.0, 0.42, -0.02], [-0.16, 0.39, 0.16],
      [0.18, 0.39, 0.14], [0.04, 0.40, -0.20], [-0.52, 0.32, 0.05]
    ];
    var bowlLinsen = [];
    for (var i = 0; i < linsenOffsets.length; i++) {
      var pos = linsenOffsets[i];
      var sMat = new THREE.MeshStandardMaterial({
        color: sweetColors[i % sweetColors.length],
        roughness: 0.38,
        metalness: 0.03
      });
      var linsen = addMesh(new THREE.Mesh(sweetGeo, sMat), bowlGroup);
      linsen.position.set(pos[0], pos[1], pos[2]);
      linsen.rotation.set((i % 3) * 0.18, i * 0.7, ((i + 1) % 3) * 0.15);
      bowlLinsen.push({ mesh: linsen, baseY: pos[1] });
    }
    addSweetHitbox("bowl", bowlGroup, 1.25, 1.0, 0.45);
    this.sweetRefs.bowl = { group: bowlGroup, linsen: bowlLinsen };

    // 3 stray Schokolinsen on the white-oak table next to the bowl
    var strayCoords = [
      { x: -6.15, z: -0.95, c: 0 },
      { x: -5.92, z: -1.35, c: 2 },
      { x: -6.48, z: -0.75, c: 1 }
    ];
    for (var s = 0; s < strayCoords.length; s++) {
      var sc = strayCoords[s];
      var stray = addMesh(
        new THREE.Mesh(
          sweetGeo,
          new THREE.MeshStandardMaterial({ color: sweetColors[sc.c], roughness: 0.38 })
        )
      );
      stray.position.set(sc.x, tableY + 0.08, sc.z);
    }

    // 2. Wrapped Bonbons & Pastel Swirl Lollipop (front-left of board)
    var candyGroup = new THREE.Group();
    candyGroup.position.set(-7.0, tableY, 2.6);
    this.scene.add(candyGroup);

    function createBonbon(colorHex, x, z, rotY) {
      var bGrp = new THREE.Group();
      bGrp.position.set(x, 0.14, z);
      bGrp.rotation.y = rotY;
      var wrapMat = new THREE.MeshStandardMaterial({ color: colorHex, roughness: 0.42 });
      var body = addMesh(new THREE.Mesh(new THREE.SphereGeometry(0.18, 16, 12), wrapMat), bGrp);
      body.scale.set(1.35, 0.85, 0.92);

      var twistGeo = new THREE.ConeGeometry(0.12, 0.22, 12);
      var leftTwist = addMesh(new THREE.Mesh(twistGeo, wrapMat), bGrp);
      leftTwist.rotation.z = -Math.PI / 2;
      leftTwist.position.x = -0.26;
      var rightTwist = addMesh(new THREE.Mesh(twistGeo, wrapMat), bGrp);
      rightTwist.rotation.z = Math.PI / 2;
      rightTwist.position.x = 0.26;
      candyGroup.add(bGrp);
      return bGrp;
    }

    createBonbon(0xe07a7a, -0.35, -0.25, 0.45);
    createBonbon(0x6fb596, 0.32, 0.35, -0.35);

    var lolliGroup = new THREE.Group();
    lolliGroup.position.set(0.15, 0.10, -0.55);
    lolliGroup.rotation.y = 0.62;
    candyGroup.add(lolliGroup);

    var stick = addMesh(
      new THREE.Mesh(
        new THREE.CylinderGeometry(0.035, 0.035, 1.25, 12),
        new THREE.MeshStandardMaterial({ color: 0xf9f6f0, roughness: 0.65 })
      ),
      lolliGroup
    );
    stick.rotation.z = Math.PI / 2;
    stick.position.x = 0.68;

    addMesh(
      new THREE.Mesh(
        new THREE.CylinderGeometry(0.42, 0.42, 0.14, 28),
        new THREE.MeshStandardMaterial({ color: 0xf2a7b8, roughness: 0.35 })
      ),
      lolliGroup
    );
    var lolliRing = addMesh(
      new THREE.Mesh(
        new THREE.TorusGeometry(0.24, 0.045, 10, 24),
        new THREE.MeshStandardMaterial({ color: 0xfff4e6, roughness: 0.4 })
      ),
      lolliGroup
    );
    lolliRing.rotation.x = Math.PI / 2;
    lolliRing.position.y = 0.06;

    addSweetHitbox("candy", candyGroup, 1.15, 0.8, 0.35);
    this.sweetRefs.candy = { group: candyGroup, lolli: lolliGroup };

    // 3. Cozy Cocoa Mug with Marshmallows (back-right above dice tray)
    var mugGroup = new THREE.Group();
    mugGroup.position.set(7.2, tableY, -2.7);
    this.scene.add(mugGroup);

    addMesh(
      new THREE.Mesh(
        new THREE.CylinderGeometry(0.86, 0.88, 0.07, 28),
        new THREE.MeshStandardMaterial({ color: 0xd3b995, roughness: 0.6 })
      ),
      mugGroup
    ).position.y = 0.035;

    var mugBodyGroup = new THREE.Group();
    mugGroup.add(mugBodyGroup);

    var mugMat = new THREE.MeshStandardMaterial({ color: 0xe7dfd2, roughness: 0.46 });
    addMesh(
      new THREE.Mesh(new THREE.CylinderGeometry(0.64, 0.58, 1.05, 28), mugMat),
      mugBodyGroup
    ).position.y = 0.59;

    var handle = addMesh(
      new THREE.Mesh(new THREE.TorusGeometry(0.28, 0.075, 12, 24, Math.PI), mugMat),
      mugBodyGroup
    );
    handle.rotation.z = -Math.PI / 2;
    handle.position.set(0.60, 0.62, 0);

    var cocoa = addMesh(
      new THREE.Mesh(
        new THREE.CylinderGeometry(0.57, 0.57, 0.04, 24),
        new THREE.MeshStandardMaterial({ color: 0x5c3a28, roughness: 0.32 })
      ),
      mugBodyGroup
    );
    cocoa.position.y = 1.08;

    var marshMat = new THREE.MeshStandardMaterial({ color: 0xfffaf2, roughness: 0.72 });
    var marshPos = [[-0.16, 0.12], [0.18, 0.04], [-0.04, -0.20]];
    var marshmallows = [];
    for (var m = 0; m < marshPos.length; m++) {
      var marsh = addMesh(new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.12, 14), marshMat), mugBodyGroup);
      marsh.position.set(marshPos[m][0], 1.12, marshPos[m][1]);
      marsh.rotation.z = (m - 1) * 0.15;
      marshmallows.push({ mesh: marsh, baseY: 1.12 });
    }
    addSweetHitbox("mug", mugGroup, 0.95, 1.4, 0.65);
    this.sweetRefs.mug = { body: mugBodyGroup, marshmallows: marshmallows };

    // 4. Stoneware Plate with 2 Chocolate-Chip Cookies (back-right)
    var plateGroup = new THREE.Group();
    plateGroup.position.set(6.2, tableY, -4.6);
    this.scene.add(plateGroup);

    addMesh(
      new THREE.Mesh(
        new THREE.CylinderGeometry(0.95, 0.72, 0.08, 32),
        new THREE.MeshStandardMaterial({ color: 0xf4ede2, roughness: 0.45 })
      ),
      plateGroup
    ).position.y = 0.04;

    var cookieMat = new THREE.MeshStandardMaterial({ color: 0xc9965b, roughness: 0.78 });
    var chipMat = new THREE.MeshStandardMaterial({ color: 0x4b3121, roughness: 0.52 });
    var cookieOffsets = [
      { x: -0.26, z: 0.14, y: 0.13 },
      { x: 0.24, z: -0.14, y: 0.15 }
    ];
    var cookies = [];
    for (var c = 0; c < cookieOffsets.length; c++) {
      var co = cookieOffsets[c];
      var cookieGrp = new THREE.Group();
      cookieGrp.position.set(co.x, co.y, co.z);
      cookieGrp.rotation.z = c === 1 ? -0.12 : 0.04;
      addMesh(new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.38, 0.09, 20), cookieMat), cookieGrp);

      var chipPts = [[-0.12, 0.08], [0.14, 0.10], [0.02, -0.15], [-0.15, -0.12]];
      for (var cp = 0; cp < chipPts.length; cp++) {
        var chip = addMesh(new THREE.Mesh(new THREE.SphereGeometry(0.045, 8, 8), chipMat), cookieGrp);
        chip.position.set(chipPts[cp][0], 0.045, chipPts[cp][1]);
      }
      plateGroup.add(cookieGrp);
      cookies.push({ group: cookieGrp, baseY: co.y });
    }
    addSweetHitbox("cookies", plateGroup, 1.0, 0.7, 0.3);
    this.sweetRefs.cookies = { group: plateGroup, cookies: cookies };
  };

  NoraSceneController.prototype._triggerSweetEasterEgg = function (sweetId) {
    if (sweetId === "bowl" && this.sweetRefs.bowl) {
      if (Audio) Audio.playCandyPop();
      var list = this.sweetRefs.bowl.linsen;
      var picks = [7, 13, 14, 15, 16];
      for (var i = 0; i < picks.length; i++) {
        (function (item, delayScale) {
          var peak = 0.28 + delayScale * 0.12;
          this.activeAnimations.push({
            elapsed: 0,
            duration: 0.42,
            update: function (t) {
              item.mesh.position.y = item.baseY + Math.sin(t * Math.PI) * peak;
            },
            finish: function () {
              item.mesh.position.y = item.baseY;
            }
          });
        }).call(this, list[picks[i]], i * 0.25);
      }
    } else if (sweetId === "candy" && this.sweetRefs.candy) {
      if (Audio) Audio.playCandyPop();
      var lolli = this.sweetRefs.candy.lolli;
      var startRot = lolli.rotation.y;
      this.activeAnimations.push({
        elapsed: 0,
        duration: 0.44,
        update: function (t) {
          lolli.rotation.y = startRot + Math.sin(t * Math.PI * 2) * 0.35;
          lolli.position.y = 0.10 + Math.sin(t * Math.PI) * 0.18;
        },
        finish: function () {
          lolli.rotation.y = startRot;
          lolli.position.y = 0.10;
        }
      });
    } else if (sweetId === "mug" && this.sweetRefs.mug) {
      if (Audio) Audio.playCeramicClink();
      var body = this.sweetRefs.mug.body;
      var marshes = this.sweetRefs.mug.marshmallows;
      this.activeAnimations.push({
        elapsed: 0,
        duration: 0.48,
        update: function (t) {
          var damp = 1 - t;
          body.rotation.z = Math.sin(t * Math.PI * 3) * 0.08 * damp;
          for (var m = 0; m < marshes.length; m++) {
            marshes[m].mesh.position.y = marshes[m].baseY + Math.sin(t * Math.PI * 2 + m) * 0.06 * damp;
          }
        },
        finish: function () {
          body.rotation.z = 0;
          for (var m = 0; m < marshes.length; m++) {
            marshes[m].mesh.position.y = marshes[m].baseY;
          }
        }
      });
    } else if (sweetId === "cookies" && this.sweetRefs.cookies) {
      if (Audio) Audio.playCeramicClink();
      var cookieObj = this.sweetRefs.cookies.cookies[1];
      var startY = cookieObj.baseY;
      var startRotY = cookieObj.group.rotation.y;
      this.activeAnimations.push({
        elapsed: 0,
        duration: 0.40,
        update: function (t) {
          cookieObj.group.position.y = startY + Math.sin(t * Math.PI) * 0.28;
          cookieObj.group.rotation.y = startRotY + t * Math.PI;
        },
        finish: function () {
          cookieObj.group.position.y = startY;
          cookieObj.group.rotation.y = startRotY + Math.PI;
        }
      });
    }
  };

  NoraSceneController.prototype._buildDiceTrayAndDice = function () {
    // Beechwood tray frame
    var trayBase = new THREE.Mesh(
      new THREE.CylinderGeometry(1.45, 1.52, 0.16, 36),
      new THREE.MeshStandardMaterial({ color: 0xd3b995, roughness: 0.58 })
    );
    trayBase.position.set(TRAY_POS.x, 0.0, TRAY_POS.z);
    trayBase.castShadow = true;
    trayBase.receiveShadow = true;
    this.scene.add(trayBase);

    // Warm cream felt inlay
    var felt = new THREE.Mesh(
      new THREE.CylinderGeometry(1.24, 1.24, 0.17, 36),
      new THREE.MeshStandardMaterial({ color: 0xf4ece0, roughness: 0.88 })
    );
    felt.position.set(TRAY_POS.x, 0.005, TRAY_POS.z);
    felt.receiveShadow = true;
    this.scene.add(felt);

    // Active turn invitation ring around tray (tinted per player)
    this.trayGlowRing = new THREE.Mesh(
      new THREE.RingGeometry(1.26, 1.40, 40),
      new THREE.MeshBasicMaterial({
        color: Rules.PLAYER_META[0].hex,
        transparent: true,
        opacity: 0.0,
        side: THREE.DoubleSide
      })
    );
    this.trayGlowRing.rotation.x = -Math.PI / 2;
    this.trayGlowRing.position.set(TRAY_POS.x, 0.095, TRAY_POS.z);
    this.scene.add(this.trayGlowRing);

    // Build 4 individual player-colored rounded wooden dice
    var dieGeo = createRoundedBoxGeometry(DIE_HALF * 2, 0.15, 5);
    for (var p = 0; p < 4; p++) {
      var faceMats = [];
      for (var i = 0; i < DIE_FACE_VALUES.length; i++) {
        faceMats.push(
          new THREE.MeshStandardMaterial({
            map: createDieFaceTexture(DIE_FACE_VALUES[i], p),
            roughness: 0.38,
            metalness: 0.02
          })
        );
      }
      var dieMesh = new THREE.Mesh(dieGeo, faceMats);
      dieMesh.castShadow = true;
      dieMesh.receiveShadow = true;

      var grp = new THREE.Group();
      grp.add(dieMesh);

      if (p === 0) {
        grp.position.set(TRAY_POS.x, TRAY_TOP_Y + DIE_HALF - 0.05, TRAY_POS.z);
        grp.scale.set(1, 1, 1);
      } else {
        var cp = CORNER_DIE_COORDS[p];
        grp.position.set(cp.x, BOARD_TOP_Y + DIE_HALF * 0.72, cp.z);
        grp.scale.set(0.72, 0.72, 0.72);
      }
      this.scene.add(grp);
      this.playerDice[p] = grp;
    }

    this.activeDiePlayer = 0;
    this.dieGroup = this.playerDice[0];

    // Generous invisible hitbox for active die tray
    this.dieHitbox = new THREE.Mesh(
      new THREE.CylinderGeometry(1.45, 1.45, 1.6, 20),
      new THREE.MeshBasicMaterial({ visible: false })
    );
    this.dieHitbox.position.set(TRAY_POS.x, 0.7, TRAY_POS.z);
    this.scene.add(this.dieHitbox);
  };

  NoraSceneController.prototype.setActiveDiePlayer = function (playerIndex) {
    if (!this.playerDice[playerIndex]) return;
    var prevIdx = this.activeDiePlayer;
    this.activeDiePlayer = playerIndex;
    this.dieGroup = this.playerDice[playerIndex];

    if (this.trayGlowRing) {
      this.trayGlowRing.material.color.set(Rules.PLAYER_META[playerIndex].hex);
    }

    if (prevIdx === playerIndex) {
      this.dieGroup.position.set(TRAY_POS.x, TRAY_TOP_Y + DIE_HALF - 0.05, TRAY_POS.z);
      this.dieGroup.scale.set(1, 1, 1);
      return;
    }

    if (Audio) Audio.playDieSwap();

    // Animate previous die back to its corner rest spot
    var prevDie = this.playerDice[prevIdx];
    if (prevDie && prevDie.visible) {
      var fromPrev = { x: prevDie.position.x, y: prevDie.position.y, z: prevDie.position.z };
      var toPrev = CORNER_DIE_COORDS[prevIdx];
      var restY = BOARD_TOP_Y + DIE_HALF * 0.72;
      this.activeAnimations.push({
        elapsed: 0,
        duration: 0.30,
        update: function (t) {
          var ease = 1 - Math.pow(1 - t, 3);
          var arc = Math.sin(t * Math.PI) * 0.9;
          prevDie.position.set(
            fromPrev.x + (toPrev.x - fromPrev.x) * ease,
            fromPrev.y + (restY - fromPrev.y) * ease + arc,
            fromPrev.z + (toPrev.z - fromPrev.z) * ease
          );
          var sc = 1.0 + (0.72 - 1.0) * ease;
          prevDie.scale.set(sc, sc, sc);
        },
        finish: function () {
          prevDie.position.set(toPrev.x, restY, toPrev.z);
          prevDie.scale.set(0.72, 0.72, 0.72);
        }
      });
    }

    // Animate new active die into the felt dice tray
    var nextDie = this.playerDice[playerIndex];
    var fromNext = { x: nextDie.position.x, y: nextDie.position.y, z: nextDie.position.z };
    var trayY = TRAY_TOP_Y + DIE_HALF - 0.05;
    this.activeAnimations.push({
      elapsed: 0,
      duration: 0.32,
      update: function (t) {
        var ease = 1 - Math.pow(1 - t, 3);
        var arc = Math.sin(t * Math.PI) * 1.05;
        nextDie.position.set(
          fromNext.x + (TRAY_POS.x - fromNext.x) * ease,
          fromNext.y + (trayY - fromNext.y) * ease + arc,
          fromNext.z + (TRAY_POS.z - fromNext.z) * ease
        );
        var sc = 0.72 + (1.0 - 0.72) * ease;
        nextDie.scale.set(sc, sc, sc);
      },
      finish: function () {
        nextDie.position.set(TRAY_POS.x, trayY, TRAY_POS.z);
        nextDie.scale.set(1, 1, 1);
      }
    });
  };

  NoraSceneController.prototype._buildPawns = function () {
    var pawnGeo = createPawnGeometry();
    var hitboxGeo = new THREE.CylinderGeometry(0.55, 0.55, 1.45, 16);
    var ringGeo = new THREE.RingGeometry(0.35, 0.49, 28);
    var neckCollarGeo = new THREE.TorusGeometry(0.20, 0.026, 10, 24);
    var footCollarGeo = new THREE.TorusGeometry(0.315, 0.022, 10, 24);
    var mapleCollarMat = new THREE.MeshStandardMaterial({
      color: 0xe8d3b3,
      roughness: 0.46,
      metalness: 0.02
    });

    for (var p = 0; p < 4; p++) {
      this.pawns[p] = [];
      var color = Rules.PLAYER_META[p].hex;
      var stainTex = createWoodStainTexture(color);

      for (var i = 0; i < Rules.PAWNS_PER_PLAYER; i++) {
        var group = new THREE.Group();

        var mat = new THREE.MeshStandardMaterial({
          map: stainTex,
          roughness: 0.36,
          metalness: 0.04
        });
        var mesh = new THREE.Mesh(pawnGeo, mat);
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        group.add(mesh);

        // Turned natural-beechwood neck & foot collar rings
        var neckRing = new THREE.Mesh(neckCollarGeo, mapleCollarMat);
        neckRing.rotation.x = Math.PI / 2;
        neckRing.position.y = 0.63;
        group.add(neckRing);

        var footRing = new THREE.Mesh(footCollarGeo, mapleCollarMat);
        footRing.rotation.x = Math.PI / 2;
        footRing.position.y = 0.05;
        group.add(footRing);

        var ring = new THREE.Mesh(
          ringGeo,
          new THREE.MeshBasicMaterial({
            color: 0xe6a832,
            transparent: true,
            opacity: 0.0,
            side: THREE.DoubleSide
          })
        );
        ring.rotation.x = -Math.PI / 2;
        ring.position.y = 0.025;
        group.add(ring);

        var hitbox = new THREE.Mesh(hitboxGeo, new THREE.MeshBasicMaterial({ visible: false }));
        hitbox.position.y = 0.65;
        hitbox.userData = { pawnKey: p + "_" + i, player: p, pawnIndex: i };
        group.add(hitbox);

        var pos = Rules.BASE_COORDS[p][i];
        group.position.set(pos.x, BOARD_TOP_Y + 0.015, pos.z);
        this.scene.add(group);

        this.pawns[p][i] = {
          group: group,
          mesh: mesh,
          ring: ring,
          hitbox: hitbox,
          player: p,
          pawnIndex: i,
          baseY: BOARD_TOP_Y + 0.015
        };
        this.pawnHitboxes.push(hitbox);
      }
    }
  };

  NoraSceneController.prototype._buildWinnerCrown = function () {
    var crown = new THREE.Group();
    var goldMat = new THREE.MeshStandardMaterial({
      color: 0xdfac38,
      roughness: 0.32,
      metalness: 0.42
    });

    var band = new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.16, 0.14, 20), goldMat);
    band.position.y = 0.07;
    band.castShadow = true;
    crown.add(band);

    for (var i = 0; i < 5; i++) {
      var angle = (i / 5) * Math.PI * 2;
      var tip = new THREE.Mesh(new THREE.ConeGeometry(0.055, 0.14, 10), goldMat);
      tip.position.set(Math.cos(angle) * 0.145, 0.19, Math.sin(angle) * 0.145);
      tip.castShadow = true;
      crown.add(tip);
    }

    crown.visible = false;
    this.scene.add(crown);
    this.winnerCrown = crown;
  };

  NoraSceneController.prototype.setCrownOwner = function (playerIndex, animateDrop) {
    this.crownOwner = playerIndex;
    if (!this.winnerCrown) return;
    if (playerIndex === null || playerIndex === undefined || !CROWN_COORDS[playerIndex]) {
      this.winnerCrown.visible = false;
      return;
    }

    var pos = CROWN_COORDS[playerIndex];
    var restY = BOARD_TOP_Y + 0.018;
    this.winnerCrown.visible = true;

    if (animateDrop) {
      var crown = this.winnerCrown;
      this.activeAnimations.push({
        elapsed: 0,
        duration: 0.52,
        update: function (t) {
          var ease = 1 - Math.pow(1 - t, 3);
          var bounce = t > 0.72 ? Math.sin(((t - 0.72) / 0.28) * Math.PI) * 0.18 : 0;
          crown.position.set(pos.x, restY + (1 - ease) * 1.4 + bounce, pos.z);
          crown.rotation.y = t * Math.PI * 2;
        },
        finish: function () {
          crown.position.set(pos.x, restY, pos.z);
          crown.rotation.y = 0;
        }
      });
    } else {
      this.winnerCrown.position.set(pos.x, restY, pos.z);
    }
  };

  NoraSceneController.prototype.playWinConfetti = function () {
    var self = this;
    var colors = [0xc44536, 0xd99b26, 0x3f8865, 0x3b6e9c, 0xdfac38, 0xf2a7b8];
    var geo = new THREE.PlaneGeometry(0.18, 0.11);
    var flakes = [];

    for (var i = 0; i < 34; i++) {
      var mat = new THREE.MeshBasicMaterial({
        color: colors[i % colors.length],
        transparent: true,
        opacity: 0.92,
        side: THREE.DoubleSide
      });
      var mesh = new THREE.Mesh(geo, mat);
      var sx = (Math.random() - 0.5) * 9.5;
      var sz = (Math.random() - 0.5) * 9.5;
      var sy = 5.5 + Math.random() * 2.5;
      mesh.position.set(sx, sy, sz);
      this.scene.add(mesh);
      flakes.push({
        mesh: mesh,
        mat: mat,
        sx: sx,
        sy: sy,
        sz: sz,
        speed: 0.8 + Math.random() * 0.6,
        phase: Math.random() * Math.PI * 2
      });
    }

    this.activeAnimations.push({
      elapsed: 0,
      duration: 2.6,
      update: function (t) {
        for (var j = 0; j < flakes.length; j++) {
          var f = flakes[j];
          var y = Math.max(BOARD_TOP_Y + 0.04, f.sy - t * 6.2 * f.speed);
          f.mesh.position.set(
            f.sx + Math.sin(t * 6 + f.phase) * 0.35,
            y,
            f.sz + Math.cos(t * 5 + f.phase) * 0.35
          );
          f.mesh.rotation.set(t * 5 + f.phase, t * 4, f.phase);
          f.mat.opacity = t > 0.72 ? 0.92 * (1 - (t - 0.72) / 0.28) : 0.92;
        }
      },
      finish: function () {
        for (var j = 0; j < flakes.length; j++) {
          self.scene.remove(flakes[j].mesh);
          flakes[j].mat.dispose();
        }
        geo.dispose();
      }
    });
  };

  NoraSceneController.prototype.celebrateSix = function (playerIndex, state) {
    var self = this;
    if (Audio) Audio.playSixSparkle();

    // Expanding warm golden shimmer ring around dice tray
    var ringGeo = new THREE.RingGeometry(1.15, 1.38, 36);
    var ringMat = new THREE.MeshBasicMaterial({
      color: 0xf2c14e,
      transparent: true,
      opacity: 0.92,
      side: THREE.DoubleSide
    });
    var ringMesh = new THREE.Mesh(ringGeo, ringMat);
    ringMesh.rotation.x = -Math.PI / 2;
    ringMesh.position.set(TRAY_POS.x, 0.11, TRAY_POS.z);
    this.scene.add(ringMesh);

    this.activeAnimations.push({
      elapsed: 0,
      duration: 0.48,
      update: function (t) {
        var s = 1.0 + t * 0.52;
        ringMesh.scale.set(s, s, 1);
        ringMat.opacity = 0.92 * (1 - t);
      },
      finish: function () {
        self.scene.remove(ringMesh);
        ringGeo.dispose();
        ringMat.dispose();
      }
    });

    // Happy excitement hop for waiting pawns in Home Base
    var player = state && state.players[playerIndex];
    if (!player) return;
    for (var i = 0; i < Rules.PAWNS_PER_PLAYER; i++) {
      if (player.pawns[i] < 0) {
        (function (pawnObj) {
          self.activeAnimations.push({
            elapsed: 0,
            duration: 0.32,
            update: function (t) {
              pawnObj.group.position.y = pawnObj.baseY + Math.sin(t * Math.PI) * 0.28;
            },
            finish: function () {
              pawnObj.group.position.y = pawnObj.baseY;
            }
          });
        })(this.pawns[playerIndex][i]);
      }
    }
  };

  NoraSceneController.prototype._spawnGoalSparkles = function (pos) {
    var self = this;
    var geo = new THREE.SphereGeometry(0.055, 8, 8);
    var motes = [];

    for (var i = 0; i < 8; i++) {
      var angle = (i / 8) * Math.PI * 2;
      var mat = new THREE.MeshBasicMaterial({
        color: i % 2 === 0 ? 0xf5c84c : 0xfff5d6,
        transparent: true,
        opacity: 0.95
      });
      var m = new THREE.Mesh(geo, mat);
      m.position.set(pos.x, BOARD_TOP_Y + 0.35, pos.z);
      this.scene.add(m);
      motes.push({ mesh: m, mat: mat, angle: angle });
    }

    this.activeAnimations.push({
      elapsed: 0,
      duration: 0.60,
      update: function (t) {
        for (var j = 0; j < motes.length; j++) {
          var mo = motes[j];
          var r = 0.15 + t * 0.58;
          mo.mesh.position.set(
            pos.x + Math.cos(mo.angle) * r,
            BOARD_TOP_Y + 0.35 + t * 0.95,
            pos.z + Math.sin(mo.angle) * r
          );
          mo.mat.opacity = 0.95 * (1 - t);
        }
      },
      finish: function () {
        for (var j = 0; j < motes.length; j++) {
          self.scene.remove(motes[j].mesh);
          motes[j].mat.dispose();
        }
        geo.dispose();
      }
    });
  };

  NoraSceneController.prototype.syncFromState = function (state) {
    var trackBuckets = {};
    for (var p = 0; p < 4; p++) {
      var pl = state.players[p];
      var isOff = pl.type === "off";

      // Update name plaque & resting die visibility
      if (this.namePlaques[p]) {
        this.namePlaques[p].mesh.visible = !isOff;
        if (!isOff) {
          var modeMeta = Rules.getModeMeta(pl.type);
          drawPlaqueTexture(
            this.namePlaques[p].canvas,
            pl.name,
            Rules.PLAYER_META[p].hex,
            modeMeta.face
          );
          this.namePlaques[p].tex.needsUpdate = true;
        }
      }
      if (this.playerDice[p]) {
        this.playerDice[p].visible = !isOff;
      }

      // Reset goal glow rings for player
      for (var g = 0; g < Rules.GOAL_SLOTS; g++) {
        if (this.goalGlowRings[p][g]) {
          this.goalGlowRings[p][g].material.opacity = 0.0;
        }
      }

      for (var i = 0; i < Rules.PAWNS_PER_PLAYER; i++) {
        var pawnObj = this.pawns[p][i];
        if (isOff) {
          pawnObj.group.visible = false;
          continue;
        }
        pawnObj.group.visible = true;
        pawnObj.group.rotation.set(0, 0, 0);
        pawnObj.group.scale.set(1, 1, 1);

        var prog = pl.pawns[i];
        if (prog >= 0 && prog < Rules.TRACK_LENGTH) {
          var tIdx = Rules.getTrackIndex(p, prog);
          if (!trackBuckets[tIdx]) trackBuckets[tIdx] = [];
          trackBuckets[tIdx].push(pawnObj);
        } else {
          var pos = Rules.getPawnWorldPos(p, i, prog);
          pawnObj.group.position.set(pos.x, pawnObj.baseY, pos.z);
          if (prog >= Rules.TRACK_LENGTH) {
            var gIdx = prog - Rules.TRACK_LENGTH;
            if (this.goalGlowRings[p][gIdx]) {
              this.goalGlowRings[p][gIdx].material.opacity = 0.82;
            }
          }
        }
      }
    }

    // Hide crown if its owner is currently disabled
    if (this.winnerCrown && this.crownOwner !== null) {
      var ownerPl = state.players[this.crownOwner];
      this.winnerCrown.visible = Boolean(ownerPl && ownerPl.type !== "off");
    }

    var offsets = [
      [{ x: 0, z: 0 }],
      [{ x: -0.24, z: 0 }, { x: 0.24, z: 0 }],
      [{ x: -0.25, z: 0.16 }, { x: 0.25, z: 0.16 }, { x: 0, z: -0.24 }],
      [{ x: -0.24, z: -0.20 }, { x: 0.24, z: -0.20 }, { x: -0.24, z: 0.20 }, { x: 0.24, z: 0.20 }]
    ];

    for (var key in trackBuckets) {
      if (!Object.prototype.hasOwnProperty.call(trackBuckets, key)) continue;
      var bucket = trackBuckets[key];
      var basePos = Rules.TRACK_COORDS[Number(key)];
      var offSet = offsets[Math.min(bucket.length - 1, 3)];
      for (var b = 0; b < bucket.length; b++) {
        var o = offSet[b] || { x: 0, z: 0 };
        bucket[b].group.position.set(basePos.x + o.x, bucket[b].baseY, basePos.z + o.z);
      }
    }
  };

  NoraSceneController.prototype.setInteractionState = function (canRoll, legalMoves) {
    this.canRoll = Boolean(canRoll);
    this.movableMap = {};
    this.pinnedMove = null;
    this.hoveredTarget = false;
    this.targetHitbox.position.set(0, -10, 0);

    if (legalMoves && legalMoves.length) {
      for (var i = 0; i < legalMoves.length; i++) {
        var m = legalMoves[i];
        this.movableMap[m.playerIndex + "_" + m.pawnIndex] = m;
      }
    }
    this.clearPathPreview();
    this.hoveredPawnKey = null;

    // Auto-preview & clickable destination ring when only 1 legal move exists
    if (legalMoves && legalMoves.length === 1) {
      this.pinnedMove = legalMoves[0];
      var finalStep = this.pinnedMove.steps[this.pinnedMove.steps.length - 1];
      if (finalStep && finalStep.pos) {
        this.targetHitbox.position.set(finalStep.pos.x, BOARD_TOP_Y + 0.45, finalStep.pos.z);
      }
      this.showPathPreview(this.pinnedMove);
    }

    this._updateCursor();
  };

  NoraSceneController.prototype.showPathPreview = function (move) {
    this.clearPathPreview();
    if (!move || !move.steps || move.steps.length === 0) return;

    var startPos = Rules.getPawnWorldPos(move.playerIndex, move.pawnIndex, move.fromProgress);
    var points = [startPos];
    for (var i = 0; i < move.steps.length; i++) {
      points.push(move.steps[i].pos);
    }

    var dotColor = 0xe6a832;
    if (move.willCapture) dotColor = 0xc44536;
    else if (move.entersGoal) dotColor = 0x1d7a4c;
    else if (move.landsOnSafe) dotColor = 0xc9963b;

    var dotMat = new THREE.MeshBasicMaterial({
      color: dotColor,
      transparent: true,
      opacity: 0.85
    });

    for (var s = 0; s < points.length - 1; s++) {
      var a = points[s];
      var b = points[s + 1];
      var subCount = 3;
      for (var k = 1; k < subCount; k++) {
        var t = k / subCount;
        var subDot = new THREE.Mesh(new THREE.SphereGeometry(0.065, 10, 10), dotMat);
        subDot.position.set(
          a.x + (b.x - a.x) * t,
          BOARD_TOP_Y + 0.055,
          a.z + (b.z - a.z) * t
        );
        this.previewGroup.add(subDot);
      }
      if (s < points.length - 2) {
        var stepDot = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.025, 18), dotMat);
        stepDot.position.set(b.x, BOARD_TOP_Y + 0.032, b.z);
        this.previewGroup.add(stepDot);
      }
    }

    var finalPos = points[points.length - 1];
    var halo = new THREE.Mesh(
      new THREE.RingGeometry(0.32, 0.49, 32),
      new THREE.MeshBasicMaterial({
        color: dotColor,
        transparent: true,
        opacity: 0.92,
        side: THREE.DoubleSide
      })
    );
    halo.rotation.x = -Math.PI / 2;
    halo.position.set(finalPos.x, BOARD_TOP_Y + 0.036, finalPos.z);
    this.previewGroup.add(halo);
  };

  NoraSceneController.prototype.clearPathPreview = function () {
    while (this.previewGroup.children.length > 0) {
      var child = this.previewGroup.children[0];
      this.previewGroup.remove(child);
      if (child.geometry) child.geometry.dispose();
    }
  };

  NoraSceneController.prototype.animateDiceRoll = function (value, onDone) {
    var target = DIE_TARGET_ROT[value] || { x: 0, z: 0 };
    var startY = TRAY_TOP_Y + DIE_HALF - 0.05;

    this.dieAnim = {
      elapsed: 0,
      duration: 0.53,
      startRotX: this.dieGroup.rotation.x,
      startRotY: this.dieGroup.rotation.y,
      startRotZ: this.dieGroup.rotation.z,
      endRotX: target.x + Math.PI * 2,
      endRotY: Math.PI * 2 * (Math.random() > 0.5 ? 1 : -1) + (Math.random() - 0.5) * 0.25,
      endRotZ: target.z + Math.PI * 2,
      baseY: startY,
      onDone: onDone
    };
  };

  NoraSceneController.prototype.animateMove = function (move, onDone) {
    var self = this;
    var pawnObj = this.pawns[move.playerIndex][move.pawnIndex];
    var startPos = {
      x: pawnObj.group.position.x,
      z: pawnObj.group.position.z
    };

    var stepPositions = [startPos];
    for (var i = 0; i < move.steps.length; i++) {
      stepPositions.push(move.steps[i].pos);
    }

    var stepDuration = 0.132;
    var totalSteps = stepPositions.length - 1;
    var lastStepPlayed = -1;

    this.activeAnimations.push({
      elapsed: 0,
      duration: totalSteps * stepDuration,
      update: function (t) {
        var scaled = t * totalSteps;
        var idx = Math.min(totalSteps - 1, Math.floor(scaled));
        var localT = scaled - idx;

        if (idx !== lastStepPlayed) {
          lastStepPlayed = idx;
          if (Audio) Audio.playStep(idx);
        }

        var from = stepPositions[idx];
        var to = stepPositions[idx + 1];
        var arc = Math.sin(localT * Math.PI) * 0.42;

        pawnObj.group.position.set(
          from.x + (to.x - from.x) * localT,
          pawnObj.baseY + arc,
          from.z + (to.z - from.z) * localT
        );

        // Gentle forward tilt in hop direction
        var yaw = Math.atan2(to.x - from.x, to.z - from.z);
        var pitch = Math.sin(localT * Math.PI) * 0.17;
        pawnObj.group.rotation.set(Math.cos(yaw) * pitch, 0, -Math.sin(yaw) * pitch);
      },
      finish: function () {
        var finalPos = stepPositions[stepPositions.length - 1];
        pawnObj.group.position.set(finalPos.x, pawnObj.baseY, finalPos.z);
        pawnObj.group.rotation.set(0, 0, 0);

        // Soft landing cushion settle
        self.activeAnimations.push({
          elapsed: 0,
          duration: 0.11,
          update: function (st) {
            var sq = Math.sin(st * Math.PI);
            pawnObj.group.scale.set(1 + sq * 0.07, 1 - sq * 0.09, 1 + sq * 0.07);
          },
          finish: function () {
            pawnObj.group.scale.set(1, 1, 1);
          }
        });

        if (move.willCapture) {
          if (Audio) Audio.playCapture();
          self._animateCaptureReturn(move.willCapture, onDone);
        } else {
          if (move.entersGoal) {
            if (Audio) Audio.playGoalChime();
            self._spawnGoalSparkles(finalPos);
          } else if (move.landsOnSafe && Audio) {
            Audio.playSafeChime();
          }
          if (onDone) onDone();
        }
      }
    });
  };

  NoraSceneController.prototype._animateCaptureReturn = function (captured, onDone) {
    var self = this;
    var capPawn = this.pawns[captured.player][captured.pawnIndex];
    var from = { x: capPawn.group.position.x, z: capPawn.group.position.z };
    var to = Rules.BASE_COORDS[captured.player][captured.pawnIndex];

    var rippleGeo = new THREE.RingGeometry(0.28, 0.44, 32);
    var rippleMat = new THREE.MeshBasicMaterial({
      color: 0xd96b43,
      transparent: true,
      opacity: 0.9,
      side: THREE.DoubleSide
    });
    var rippleMesh = new THREE.Mesh(rippleGeo, rippleMat);
    rippleMesh.rotation.x = -Math.PI / 2;
    rippleMesh.position.set(from.x, BOARD_TOP_Y + 0.038, from.z);
    this.scene.add(rippleMesh);

    this.activeAnimations.push({
      elapsed: 0,
      duration: 0.38,
      update: function (t) {
        var scale = 1.0 + t * 2.1;
        rippleMesh.scale.set(scale, scale, 1);
        rippleMat.opacity = 0.9 * (1 - t);
      },
      finish: function () {
        self.scene.remove(rippleMesh);
        rippleGeo.dispose();
        rippleMat.dispose();
      }
    });

    this.activeAnimations.push({
      elapsed: 0,
      duration: 0.58,
      update: function (t) {
        if (t < 0.82) {
          var flyT = t / 0.82;
          var ease = 1 - Math.pow(1 - flyT, 2.5);
          var arc = Math.sin(flyT * Math.PI) * 1.55;
          capPawn.group.position.set(
            from.x + (to.x - from.x) * ease,
            capPawn.baseY + arc,
            from.z + (to.z - from.z) * ease
          );
          capPawn.group.rotation.y = flyT * Math.PI * 3.0;
          capPawn.group.rotation.z = Math.sin(flyT * Math.PI * 2.0) * 0.45;
        } else {
          var landT = (t - 0.82) / 0.18;
          var bounce = Math.sin(landT * Math.PI) * 0.18;
          capPawn.group.position.set(to.x, capPawn.baseY + bounce, to.z);
          capPawn.group.rotation.set(0, 0, (1 - landT) * 0.08);
        }
      },
      finish: function () {
        capPawn.group.position.set(to.x, capPawn.baseY, to.z);
        capPawn.group.rotation.set(0, 0, 0);
        if (onDone) onDone();
      }
    });
  };

  NoraSceneController.prototype._updatePointerNDC = function (e) {
    var rect = this.canvas.getBoundingClientRect();
    this.pointerNDC.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    this.pointerNDC.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
  };

  NoraSceneController.prototype._updateCursor = function () {
    if (this.hoveredDie && this.canRoll) {
      this.canvas.style.cursor = "pointer";
    } else if (this.hoveredPawnKey && this.movableMap[this.hoveredPawnKey]) {
      this.canvas.style.cursor = "pointer";
    } else if (this.hoveredTarget && this.pinnedMove) {
      this.canvas.style.cursor = "pointer";
    } else if (this.hoveredSweet) {
      this.canvas.style.cursor = "pointer";
    } else {
      this.canvas.style.cursor = "default";
    }
  };

  NoraSceneController.prototype._bindEvents = function () {
    var self = this;

    this._onPointerMove = function (e) {
      self._updatePointerNDC(e);
      self.raycaster.setFromCamera(self.pointerNDC, self.camera);

      // 1. Check movable pawns
      var activeHitboxes = [];
      for (var key in self.movableMap) {
        if (!Object.prototype.hasOwnProperty.call(self.movableMap, key)) continue;
        var m = self.movableMap[key];
        activeHitboxes.push(self.pawns[m.playerIndex][m.pawnIndex].hitbox);
      }

      if (activeHitboxes.length > 0) {
        var hits = self.raycaster.intersectObjects(activeHitboxes, false);
        if (hits.length > 0) {
          var hitKey = hits[0].object.userData.pawnKey;
          if (self.hoveredPawnKey !== hitKey) {
            self.hoveredPawnKey = hitKey;
            self.showPathPreview(self.movableMap[hitKey]);
          }
          self.hoveredDie = false;
          self.hoveredTarget = false;
          self.hoveredSweet = false;
          self._updateCursor();
          return;
        }
      }

      if (self.hoveredPawnKey) {
        self.hoveredPawnKey = null;
        if (self.pinnedMove) {
          self.showPathPreview(self.pinnedMove);
        } else {
          self.clearPathPreview();
        }
      }

      // 2. Check pinned single-move destination ring
      if (self.pinnedMove) {
        var tHits = self.raycaster.intersectObject(self.targetHitbox, false);
        self.hoveredTarget = tHits.length > 0;
      } else {
        self.hoveredTarget = false;
      }

      // 3. Check die
      if (self.canRoll && self.dieHitbox) {
        var dieHits = self.raycaster.intersectObject(self.dieHitbox, false);
        self.hoveredDie = dieHits.length > 0;
      } else {
        self.hoveredDie = false;
      }

      // 4. Check tabletop sweets Easter egg (lowest priority)
      if (!self.hoveredDie && !self.hoveredTarget && self.sweetHitboxes.length > 0) {
        var sHits = self.raycaster.intersectObjects(self.sweetHitboxes, false);
        self.hoveredSweet = sHits.length > 0;
      } else {
        self.hoveredSweet = false;
      }

      self._updateCursor();
    };

    this._onPointerDown = function (e) {
      if (Audio) Audio.unlock();
      self._updatePointerNDC(e);
      self.raycaster.setFromCamera(self.pointerNDC, self.camera);

      // 1. Check movable pawns
      var activeHitboxes = [];
      for (var key in self.movableMap) {
        if (!Object.prototype.hasOwnProperty.call(self.movableMap, key)) continue;
        var m = self.movableMap[key];
        activeHitboxes.push(self.pawns[m.playerIndex][m.pawnIndex].hitbox);
      }
      if (activeHitboxes.length > 0) {
        var hits = self.raycaster.intersectObjects(activeHitboxes, false);
        if (hits.length > 0) {
          var hitKey = hits[0].object.userData.pawnKey;
          var chosenMove = self.movableMap[hitKey];
          if (chosenMove && self.callbacks.onPawnClick) {
            self.callbacks.onPawnClick(chosenMove);
          }
          return;
        }
      }

      // 2. Check pinned single-move destination ring
      if (self.pinnedMove) {
        var tHits = self.raycaster.intersectObject(self.targetHitbox, false);
        if (tHits.length > 0 && self.callbacks.onPawnClick) {
          self.callbacks.onPawnClick(self.pinnedMove);
          return;
        }
      }

      // 3. Check die
      if (self.canRoll && self.dieHitbox) {
        var dieHits = self.raycaster.intersectObject(self.dieHitbox, false);
        if (dieHits.length > 0 && self.callbacks.onDieClick) {
          self.callbacks.onDieClick();
          return;
        }
      }

      // 4. Check tabletop sweets Easter egg
      if (self.sweetHitboxes.length > 0) {
        var sHits = self.raycaster.intersectObjects(self.sweetHitboxes, false);
        if (sHits.length > 0) {
          var sweetId = sHits[0].object.userData.sweetId;
          self._triggerSweetEasterEgg(sweetId);
        }
      }
    };

    this.canvas.addEventListener("pointermove", this._onPointerMove);
    this.canvas.addEventListener("pointerdown", this._onPointerDown);
    global.addEventListener("resize", this.resize.bind(this));
  };

  NoraSceneController.prototype.resize = function () {
    var parent = this.canvas.parentElement || document.body;
    var w = parent.clientWidth || global.innerWidth;
    var h = parent.clientHeight || global.innerHeight;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;

    var distScale = w / h < 1.25 ? 1.25 / Math.max(0.7, w / h) : 1.0;
    this.camera.position.set(0.85, 13.6 * distScale, 9.6 * distScale);
    this.camera.lookAt(0.75, 0.0, 0.25);
    this.camera.updateProjectionMatrix();
  };

  NoraSceneController.prototype._animate = function () {
    var self = this;
    requestAnimationFrame(function () {
      self._animate();
    });

    var dt = Math.min(this.clock.getDelta(), 0.05);
    var now = this.clock.elapsedTime;

    // 1. Active Die roll or hover pulse
    if (this.dieAnim && this.dieGroup) {
      this.dieAnim.elapsed += dt;
      var t = Math.min(1, this.dieAnim.elapsed / this.dieAnim.duration);
      var ease = 1 - Math.pow(1 - t, 3);
      var bounce = Math.sin(t * Math.PI) * 1.15;

      this.dieGroup.position.y = this.dieAnim.baseY + bounce;
      this.dieGroup.rotation.x = this.dieAnim.startRotX + (this.dieAnim.endRotX - this.dieAnim.startRotX) * ease;
      this.dieGroup.rotation.y = this.dieAnim.startRotY + (this.dieAnim.endRotY - this.dieAnim.startRotY) * ease;
      this.dieGroup.rotation.z = this.dieAnim.startRotZ + (this.dieAnim.endRotZ - this.dieAnim.startRotZ) * ease;

      if (t >= 1) {
        var cb = this.dieAnim.onDone;
        this.dieGroup.position.y = this.dieAnim.baseY;
        this.dieGroup.rotation.set(
          this.dieAnim.endRotX % (Math.PI * 2),
          this.dieAnim.endRotY % (Math.PI * 2),
          this.dieAnim.endRotZ % (Math.PI * 2)
        );
        this.dieAnim = null;
        if (cb) cb();
      }
    } else if (this.dieGroup && this.activeAnimations.length === 0) {
      var targetY = TRAY_TOP_Y + DIE_HALF - 0.05;
      if (this.canRoll) {
        targetY += (this.hoveredDie ? 0.18 : 0.06 + Math.sin(now * 3.4) * 0.04);
      }
      this.dieGroup.position.y += (targetY - this.dieGroup.position.y) * 0.22;
    }

    if (this.trayGlowRing) {
      var targetOpacity = this.canRoll ? (this.hoveredDie ? 0.85 : 0.42 + Math.sin(now * 3.6) * 0.20) : 0.0;
      this.trayGlowRing.material.opacity += (targetOpacity - this.trayGlowRing.material.opacity) * 0.2;
    }

    // 2. Movable pawn glow & hover lift
    for (var p = 0; p < 4; p++) {
      for (var i = 0; i < Rules.PAWNS_PER_PLAYER; i++) {
        var key = p + "_" + i;
        var pawnObj = this.pawns[p][i];
        var isMovable = Boolean(this.movableMap[key]);
        var isHovered = this.hoveredPawnKey === key;

        var ringTarget = isMovable ? (isHovered ? 0.95 : 0.55 + Math.sin(now * 4.2 + i) * 0.22) : 0.0;
        pawnObj.ring.material.opacity += (ringTarget - pawnObj.ring.material.opacity) * 0.22;

        if (this.activeAnimations.length === 0) {
          var liftTarget = pawnObj.baseY + (isHovered && isMovable ? 0.22 : 0.0);
          pawnObj.group.position.y += (liftTarget - pawnObj.group.position.y) * 0.24;
        }
      }
    }

    // 3. Active animations
    for (var a = this.activeAnimations.length - 1; a >= 0; a--) {
      var anim = this.activeAnimations[a];
      anim.elapsed += dt;
      var prog = Math.min(1, anim.elapsed / Math.max(0.01, anim.duration));
      anim.update(prog);
      if (prog >= 1) {
        this.activeAnimations.splice(a, 1);
        anim.finish();
      }
    }

    this.renderer.render(this.scene, this.camera);
  };

  global.NoraScene = NoraSceneController;
})(window);
