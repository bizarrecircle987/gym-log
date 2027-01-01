/* body3d.js — window.Body3D : procedural 3D muscle map (needs global THREE r160)
 *
 * How the figure is made
 *   The body is one implicit surface, so there are no gaps or overlapping shells.
 *   - PARTS (torso, arm, leg) are lofts: per height y, a centre and four radii (out/in/front/back).
 *   - Muscles are PATCHES drawn on a part in (angle°, y): 0=front, 90=outer side, 180=back, 270/-90=inner side.
 *     Every patch domes the surface by `h` metres over an edge width `w`.
 *   - Head, hands, feet and the glutes are extra smooth-blended volumes.
 *   The surface is meshed once for the half x>=0 (surface nets), cut exactly along the muscle borders,
 *   mirrored, and split into one mesh per muscle id. To restyle anatomy edit the tables, nothing else.
 *
 * Part view (setParts)
 *   The finished surface is also cut by the planes in CUTS into body segments. Every plane gets a flat closing cap.
 *   A mesh keeps its triangles sorted by segment, so showing a part = drawing one or two index ranges, no new geometry.
 */
(function () {
  'use strict';
  var IDS = ['chest_upper', 'chest_mid', 'chest_lower', 'traps_upper', 'traps_mid', 'traps_lower', 'rhomboids', 'lats_upper',
    'lats_lower', 'erectors', 'rotator_cuff', 'delt_front', 'delt_side', 'delt_rear', 'biceps', 'brachialis', 'triceps_long',
    'triceps_lateral', 'forearm_flexors', 'forearm_extensors', 'abs_upper', 'abs_lower', 'obliques', 'glute_max', 'glute_med',
    'quads_rectus', 'quads_lateral', 'quads_medial', 'hamstrings', 'adductors', 'calves_gastro', 'calves_soleus'];
  var BASE = IDS.length, NL = BASE + 1;          // label index of the neutral body
  var CELL = 0.0108;                              // mesh resolution in metres

  /* ---------- anatomy tables (metres, figure is 1.80 tall) ---------- */
  // rows: y, centre x, centre z, out, in, front, back
  var PART_DEF = {
    torso: { R: 0.15, rows: [
      [0.820, 0, -0.012, 0.075, 0.075, 0.070, 0.075],
      [0.860, 0, -0.012, 0.125, 0.125, 0.086, 0.092],
      [0.910, 0, -0.010, 0.158, 0.158, 0.096, 0.098],
      [0.960, 0, -0.006, 0.159, 0.159, 0.100, 0.092],
      [1.010, 0, 0.000, 0.146, 0.146, 0.099, 0.082],
      [1.070, 0, 0.004, 0.130, 0.130, 0.098, 0.079],
      [1.130, 0, 0.004, 0.133, 0.133, 0.099, 0.085],
      [1.200, 0, 0.000, 0.153, 0.153, 0.105, 0.097],
      [1.270, 0, -0.005, 0.168, 0.168, 0.112, 0.108],
      [1.340, 0, -0.010, 0.177, 0.177, 0.114, 0.110],
      [1.390, 0, -0.016, 0.176, 0.176, 0.105, 0.103],
      [1.430, 0, -0.022, 0.170, 0.170, 0.088, 0.090],
      [1.460, 0, -0.025, 0.157, 0.157, 0.073, 0.077],
      [1.485, 0, -0.025, 0.126, 0.126, 0.063, 0.068],
      [1.510, 0, -0.022, 0.085, 0.085, 0.057, 0.062],
      [1.545, 0, -0.016, 0.063, 0.063, 0.054, 0.057],
      [1.600, 0, -0.008, 0.058, 0.058, 0.052, 0.058],
      [1.660, 0, -0.004, 0.056, 0.056, 0.045, 0.060]] },
    arm: { R: 0.055, rows: [
      [0.860, 0.336, 0.022, 0.018, 0.018, 0.027, 0.026],
      [0.895, 0.329, 0.018, 0.019, 0.019, 0.026, 0.026],
      [0.940, 0.320, 0.012, 0.024, 0.023, 0.028, 0.028],
      [1.000, 0.309, 0.004, 0.033, 0.031, 0.034, 0.034],
      [1.060, 0.297, -0.004, 0.040, 0.037, 0.040, 0.038],
      [1.100, 0.289, -0.009, 0.041, 0.038, 0.042, 0.038],
      [1.145, 0.279, -0.014, 0.037, 0.036, 0.038, 0.036],
      [1.190, 0.268, -0.017, 0.038, 0.037, 0.042, 0.042],
      [1.250, 0.254, -0.019, 0.041, 0.041, 0.050, 0.050],
      [1.310, 0.240, -0.020, 0.044, 0.044, 0.051, 0.053],
      [1.360, 0.226, -0.020, 0.052, 0.052, 0.054, 0.056],
      [1.400, 0.214, -0.020, 0.057, 0.060, 0.057, 0.058],
      [1.430, 0.206, -0.020, 0.054, 0.064, 0.054, 0.055],
      [1.456, 0.200, -0.020, 0.041, 0.060, 0.042, 0.043],
      [1.473, 0.195, -0.020, 0.024, 0.048, 0.026, 0.026],
      [1.481, 0.190, -0.020, 0.004, 0.010, 0.004, 0.004]] },
    leg: { R: 0.075, rows: [
      [0.050, 0.127, -0.022, 0.026, 0.026, 0.034, 0.036],
      [0.090, 0.126, -0.022, 0.030, 0.031, 0.034, 0.036],
      [0.140, 0.125, -0.021, 0.030, 0.030, 0.034, 0.036],
      [0.200, 0.123, -0.018, 0.037, 0.037, 0.038, 0.043],
      [0.270, 0.121, -0.015, 0.047, 0.046, 0.044, 0.056],
      [0.340, 0.119, -0.012, 0.056, 0.056, 0.047, 0.066],
      [0.400, 0.117, -0.009, 0.056, 0.054, 0.047, 0.063],
      [0.450, 0.115, -0.005, 0.047, 0.047, 0.048, 0.052],
      [0.500, 0.113, 0.000, 0.046, 0.047, 0.054, 0.048],
      [0.550, 0.112, 0.003, 0.053, 0.053, 0.057, 0.054],
      [0.620, 0.109, 0.005, 0.064, 0.060, 0.064, 0.065],
      [0.700, 0.105, 0.004, 0.074, 0.069, 0.072, 0.073],
      [0.780, 0.100, 0.000, 0.080, 0.077, 0.078, 0.078],
      [0.850, 0.095, -0.004, 0.081, 0.080, 0.080, 0.078],
      [0.910, 0.092, -0.006, 0.076, 0.070, 0.074, 0.070],
      [0.970, 0.088, -0.008, 0.055, 0.050, 0.050, 0.050],
      [1.000, 0.085, -0.008, 0.010, 0.010, 0.010, 0.010]] }
  };
  // [part, label ('' = neutral relief only), height, edge width, fibre pivot or angle, polygon [angle, y]...]
  var P = [];
  function patch(part, id, h, w, fib, pts) { P.push({ part: part, id: id, h: h, w: w, fib: fib, pts: pts }); }

  // id null = shared mass under several muscles: adds volume, never owns surface
  // chest: three fan bands converging on the upper arm
  patch('torso', null, 0.017, 0.060, 0, [[2, 1.420], [30, 1.436], [60, 1.436], [92, 1.420], [92, 1.350], [74, 1.318], [54, 1.274], [30, 1.252], [12, 1.262], [2, 1.290]]);
  patch('torso', 'chest_upper', 0.008, 0.034, [104, 1.395], [[3, 1.424], [20, 1.438], [45, 1.445], [70, 1.440], [92, 1.420], [92, 1.402], [66, 1.402], [34, 1.388], [3, 1.374]]);
  patch('torso', 'chest_mid', 0.009, 0.034, [104, 1.395], [[3, 1.375], [34, 1.389], [66, 1.403], [92, 1.403], [92, 1.384], [68, 1.366], [36, 1.334], [3, 1.314]]);
  patch('torso', 'chest_lower', 0.010, 0.034, [104, 1.395], [[3, 1.315], [36, 1.335], [68, 1.367], [92, 1.385], [90, 1.352], [72, 1.314], [54, 1.274], [30, 1.252], [12, 1.260], [4, 1.278]]);
  // abs
  patch('torso', null, 0.006, 0.040, 0, [[1, 1.262], [26, 1.256], [33, 1.160], [32, 1.020], [24, 0.940], [10, 0.880], [1, 0.870]]);
  [[1.256, 1.201, 29], [1.200, 1.145, 28], [1.144, 1.086, 28]].forEach(function (r) {
    patch('torso', 'abs_upper', 0.0085, 0.024, 0, [[2, r[0]], [r[2] - 6, r[0]], [r[2], r[0] - 0.010], [r[2], r[1] + 0.010], [r[2] - 6, r[1]], [2, r[1]]]);
  });
  patch('torso', 'abs_lower', 0.0085, 0.024, 0, [[2, 1.085], [22, 1.085], [28, 1.074], [28, 1.020], [22, 1.006], [2, 1.006]]);
  patch('torso', 'abs_lower', 0.007, 0.028, 0, [[2, 1.005], [22, 1.005], [28, 0.990], [23, 0.945], [14, 0.900], [2, 0.878]]);
  // obliques, with serratus fingers above
  patch('torso', 'obliques', 0.010, 0.050, 50, [[27, 1.215], [38, 1.228], [60, 1.206], [82, 1.186], [100, 1.150], [118, 1.090], [132, 1.036], [122, 1.010], [92, 0.998], [68, 0.976], [46, 0.930], [24, 0.890], [28, 0.940], [30, 1.000]]);
  [[1.250, 36, 64], [1.277, 56, 78], [1.303, 70, 88]].forEach(function (s) {
    patch('torso', 'obliques', 0.005, 0.018, 90, [[s[1], s[0] - 0.030], [s[1] + 7, s[0]], [s[2], s[0] + 0.010], [s[2] + 14, s[0] - 0.008], [s[2] + 4, s[0] - 0.040], [s[1] + 12, s[0] - 0.050]]);
  });
  // trapezius kite
  patch('torso', null, 0.007, 0.045, 0, [[186, 1.580], [150, 1.560], [118, 1.505], [96, 1.470], [128, 1.400], [152, 1.360], [166, 1.240], [186, 1.150]]);
  patch('torso', 'traps_upper', 0.008, 0.034, 35, [[181, 1.590], [158, 1.590], [138, 1.565], [116, 1.525], [84, 1.506], [70, 1.482], [84, 1.460], [112, 1.456], [150, 1.440], [181, 1.424]]);
  patch('torso', 'traps_mid', 0.008, 0.032, 90, [[181, 1.425], [150, 1.441], [112, 1.457], [106, 1.438], [128, 1.406], [150, 1.374], [164, 1.352], [181, 1.340]]);
  patch('torso', 'traps_lower', 0.007, 0.030, -20, [[181, 1.342], [164, 1.354], [151, 1.373], [148, 1.360], [156, 1.306], [166, 1.236], [175, 1.165], [181, 1.145]]);
  patch('torso', 'rhomboids', 0.008, 0.024, 50, [[150, 1.374], [152, 1.340], [163, 1.258], [156, 1.254], [142, 1.276], [134, 1.324], [136, 1.386]]);
  patch('torso', 'rotator_cuff', 0.014, 0.036, 65, [[136, 1.396], [136, 1.360], [135, 1.312], [128, 1.286], [112, 1.296], [94, 1.338], [92, 1.380], [108, 1.426]]);
  patch('torso', null, 0.012, 0.060, 0, [[84, 1.350], [102, 1.306], [124, 1.284], [156, 1.256], [170, 1.200], [160, 1.060], [146, 1.020], [128, 1.070], [100, 1.150], [80, 1.240]]);
  patch('torso', 'lats_upper', 0.009, 0.040, [84, 1.390], [[90, 1.352], [102, 1.310], [120, 1.288], [140, 1.276], [156, 1.254], [167, 1.234], [168, 1.186], [146, 1.166], [122, 1.166], [98, 1.186], [82, 1.224], [78, 1.264], [82, 1.320]]);
  patch('torso', 'lats_lower', 0.008, 0.040, 38, [[82, 1.224], [98, 1.187], [122, 1.167], [146, 1.167], [168, 1.187], [164, 1.110], [158, 1.050], [149, 1.012], [134, 1.036], [118, 1.090], [98, 1.156], [84, 1.196]]);
  patch('torso', 'erectors', 0.013, 0.026, 0, [[178.5, 1.160], [174, 1.176], [167, 1.182], [164, 1.110], [158, 1.046], [150, 1.004], [162, 0.970], [178.5, 0.950]]);
  patch('torso', 'glute_med', 0.013, 0.040, 0, [[150, 1.012], [130, 1.026], [110, 1.010], [88, 1.000], [62, 0.980], [46, 0.945], [58, 0.890], [92, 0.866], [116, 0.920], [140, 0.968], [154, 0.990]]);

  // deltoid caps
  patch('arm', 'delt_front', 0.010, 0.034, [92, 1.275], [[-95, 1.476], [-10, 1.486], [42, 1.486], [46, 1.430], [58, 1.360], [84, 1.285], [62, 1.300], [24, 1.332], [-20, 1.362], [-70, 1.390], [-110, 1.420]]);
  patch('arm', 'delt_side', 0.011, 0.034, 0, [[42, 1.488], [90, 1.488], [136, 1.488], [132, 1.430], [120, 1.360], [98, 1.276], [84, 1.276], [58, 1.360], [46, 1.430]]);
  patch('arm', 'delt_rear', 0.010, 0.034, [92, 1.275], [[136, 1.488], [200, 1.486], [262, 1.472], [272, 1.425], [236, 1.392], [196, 1.366], [158, 1.330], [122, 1.300], [98, 1.283], [120, 1.360], [132, 1.430]]);
  // upper arm
  patch('arm', 'biceps', 0.013, 0.036, 0, [[-34, 1.366], [20, 1.338], [50, 1.310], [60, 1.260], [50, 1.205], [22, 1.164], [-8, 1.150], [-40, 1.176], [-64, 1.235], [-62, 1.310]]);
  patch('arm', 'brachialis', 0.007, 0.018, 0, [[70, 1.302], [84, 1.284], [94, 1.230], [84, 1.176], [58, 1.146], [34, 1.154], [50, 1.202], [61, 1.255]]);
  patch('arm', 'brachialis', 0.005, 0.016, 0, [[-60, 1.270], [-66, 1.200], [-40, 1.164], [-76, 1.152], [-90, 1.200], [-84, 1.260]]);
  patch('arm', 'triceps_lateral', 0.013, 0.030, 15, [[98, 1.285], [122, 1.306], [158, 1.330], [176, 1.300], [178, 1.240], [170, 1.195], [140, 1.172], [106, 1.172], [95, 1.225]]);
  patch('arm', 'triceps_long', 0.013, 0.032, -10, [[160, 1.334], [200, 1.372], [246, 1.394], [270, 1.340], [274, 1.260], [262, 1.200], [232, 1.172], [196, 1.180], [180, 1.200], [179, 1.300]]);
  // forearm
  patch('arm', 'forearm_extensors', 0.010, 0.040, -8, [[44, 1.190], [84, 1.182], [130, 1.140], [186, 1.112], [188, 1.040], [170, 0.970], [140, 0.915], [112, 0.896], [84, 0.915], [50, 0.960], [30, 1.020], [16, 1.080], [18, 1.146]]);
  patch('arm', 'forearm_flexors', 0.009, 0.036, 14, [[12, 1.136], [-30, 1.146], [-90, 1.150], [-140, 1.126], [-166, 1.100], [-168, 1.030], [-150, 0.970], [-110, 0.910], [-70, 0.892], [-24, 0.905], [14, 0.960], [26, 1.020], [14, 1.080]]);

  // thigh
  patch('leg', 'quads_rectus', 0.010, 0.038, 0, [[-8, 0.975], [16, 0.985], [38, 0.965], [34, 0.880], [35, 0.760], [30, 0.650], [14, 0.565], [0, 0.550], [-12, 0.575], [-22, 0.660], [-20, 0.770], [-2, 0.890]]);
  patch('leg', 'quads_lateral', 0.010, 0.050, -12, [[34, 0.965], [66, 0.950], [100, 0.880], [118, 0.770], [116, 0.640], [100, 0.545], [70, 0.508], [44, 0.516], [22, 0.558], [31, 0.650], [36, 0.760]]);
  patch('leg', 'quads_medial', 0.012, 0.034, 22, [[-22, 0.715], [-24, 0.650], [-14, 0.570], [-26, 0.518], [-54, 0.498], [-82, 0.520], [-88, 0.570], [-68, 0.640], [-44, 0.700], [-30, 0.735]]);
  patch('leg', 'adductors', 0.008, 0.050, -22, [[-10, 0.980], [-6, 0.890], [-19, 0.790], [-26, 0.735], [-46, 0.690], [-70, 0.630], [-92, 0.570], [-106, 0.590], [-122, 0.680], [-130, 0.780], [-124, 0.870], [-80, 0.895], [-40, 0.930], [-24, 0.985]]);
  patch('leg', 'hamstrings', 0.011, 0.034, -5, [[124, 0.850], [152, 0.850], [178, 0.830], [179, 0.680], [172, 0.600], [152, 0.535], [138, 0.480], [122, 0.476], [116, 0.540], [118, 0.660]]);
  patch('leg', 'hamstrings', 0.011, 0.034, 5, [[181, 0.830], [208, 0.850], [228, 0.830], [236, 0.720], [244, 0.610], [254, 0.530], [246, 0.476], [226, 0.482], [206, 0.540], [186, 0.605], [181, 0.680]]);
  // lower leg
  patch('leg', 'calves_gastro', 0.013, 0.034, 0, [[178, 0.450], [160, 0.478], [138, 0.466], [116, 0.420], [106, 0.360], [114, 0.306], [140, 0.276], [166, 0.272], [178, 0.292]]);
  patch('leg', 'calves_gastro', 0.014, 0.034, 0, [[182, 0.450], [202, 0.480], [226, 0.470], [250, 0.420], [262, 0.350], [250, 0.286], [222, 0.252], [196, 0.248], [182, 0.276]]);
  patch('leg', 'calves_soleus', 0.008, 0.026, 0, [[178, 0.290], [160, 0.270], [136, 0.272], [112, 0.304], [104, 0.360], [98, 0.416], [82, 0.396], [78, 0.310], [94, 0.230], [130, 0.170], [166, 0.120], [194, 0.120], [226, 0.170], [262, 0.225], [286, 0.300], [282, 0.380], [264, 0.406], [264, 0.350], [252, 0.284], [224, 0.248], [196, 0.244]]);
  // neutral relief: shin muscle, kneecap
  patch('leg', '', 0.007, 0.034, 0, [[8, 0.450], [50, 0.455], [80, 0.400], [76, 0.290], [50, 0.170], [10, 0.120], [-2, 0.200], [2, 0.330]]);
  patch('leg', '', 0.010, 0.030, 0, [[0, 0.550], [24, 0.534], [30, 0.500], [14, 0.462], [-12, 0.460], [-28, 0.498], [-22, 0.534]]);

  /* ---------- body segments ---------- */
  var GROUPS = {
    '가슴': ['chest_upper', 'chest_mid', 'chest_lower'],
    '등': ['traps_upper', 'traps_mid', 'traps_lower', 'rhomboids', 'lats_upper', 'lats_lower', 'erectors', 'rotator_cuff'],
    '어깨': ['delt_front', 'delt_side', 'delt_rear'],
    '팔': ['biceps', 'brachialis', 'triceps_long', 'triceps_lateral', 'forearm_flexors', 'forearm_extensors'],
    '복근': ['abs_upper', 'abs_lower', 'obliques'], '둔근': ['glute_max', 'glute_med'],
    '하체': ['quads_rectus', 'quads_lateral', 'quads_medial', 'hamstrings', 'adductors', 'calves_gastro', 'calves_soleus']
  };
  // segments along the trunk and legs, top to bottom, then along the arm. Neighbours touch, so any run of them is one piece.
  var HEAD = 0, THORAX = 1, RIBS = 2, ABDOMEN = 3, HIP_A = 4, HIP_B = 5, BUTTOCK = 6, THIGH = 7, SHANK = 8, SHOULDER = 9, UPPER_ARM = 10, FOREARM = 11, NSEG = 12;
  // cutting planes: [segment above, below, a, b, c, d] keep "above" where a*x + b*y + c*z > d  (x>=0 half, mirrored)
  var CUTS = [
    [HEAD, THORAX, 0, 1, 0.42, 1.571], [THORAX, RIBS, 0, 1, 0, 1.268], [RIBS, ABDOMEN, 0, 1, 0, 1.215], [ABDOMEN, HIP_A, 0, 1, 0, 1.042],
    [HIP_A, HIP_B, 0, 1, -0.25, 0.965], [HIP_B, BUTTOCK, -0.55, 1, 0, 0.845], [BUTTOCK, THIGH, 0, 1, 0, 0.735], [THIGH, SHANK, 0, 1, 0, 0.455],
    [SHOULDER, UPPER_ARM, -0.22, 1, 0, 1.200], [UPPER_ARM, FOREARM, -0.17, 1, 0, 1.068]];
  // parts arm from trunk; both are always shown together where they meet, so this one needs no cap
  var ARMHOLE = [SHOULDER, THORAX, 1, 0.133, 0, 0.3585];
  var REACH = {}; // muscle → [first, last] trunk segment, or [arm segment]
  (function () {
    function r(ids, v) { ids.split(' ').forEach(function (i) { REACH[i] = v; }); }
    r('chest_upper chest_mid chest_lower traps_upper traps_mid rhomboids rotator_cuff', [THORAX, RIBS]);
    r('traps_lower lats_upper', [THORAX, ABDOMEN]); r('lats_lower', [THORAX, HIP_A]);
    r('erectors', [ABDOMEN, HIP_A]); // legs + lower back: the waist is enough, no untrained chest and arms
    r('abs_upper abs_lower obliques', [RIBS, HIP_B]); r('glute_max glute_med', [HIP_A, BUTTOCK]);
    r('quads_rectus quads_lateral quads_medial hamstrings adductors', [HIP_A, THIGH]); r('calves_gastro calves_soleus', [HIP_A, SHANK]);
    r('delt_front delt_side delt_rear', [SHOULDER]); r('biceps brachialis triceps_long triceps_lateral', [UPPER_ARM]); r('forearm_flexors forearm_extensors', [FOREARM]);
  })();
  function expand(parts) { // groups and ids → {id:true}
    var o = {};
    (Array.isArray(parts) ? parts : [parts]).forEach(function (p) { if (GROUPS[p]) GROUPS[p].forEach(function (i) { o[i] = true; }); else if (REACH[p]) o[p] = true; });
    return o;
  }
  // smallest connected run of segments that holds every wanted muscle; trunk and arm both are ranges
  function segmentsFor(ids) {
    var a = 99, b = -1, arm = -1, all = true;
    IDS.forEach(function (i) {
      if (!ids[i]) { all = false; return; }
      var r = REACH[i];
      if (r.length === 1) { arm = Math.max(arm, r[0]); a = Math.min(a, THORAX); b = Math.max(b, RIBS); } // arms meet at the upper torso
      else { a = Math.min(a, r[0]); b = Math.max(b, r[1]); }
    });
    if (b < 0) return { a: HEAD, b: SHANK, arm: FOREARM };
    if (all || (arm === FOREARM && b === SHANK)) a = HEAD; // everything from hand to foot: complete the figure
    if (a <= THORAX && arm < SHOULDER) arm = SHOULDER; // an upper torso always keeps its shoulder caps: a cut through the armpit never looks clean
    return { a: a, b: b, arm: arm };
  }
  function inSeg(r, s) { return s < SHOULDER ? s >= r.a && s <= r.b : s <= r.arm; }

  /* ---------- compile tables ---------- */
  var LUT = 0.002, D2R = Math.PI / 180;
  function cubic(rows, col, y) { // monotone-ish Hermite through rows
    var n = rows.length, i = 0;
    if (y <= rows[0][0]) return rows[0][col];
    if (y >= rows[n - 1][0]) return rows[n - 1][col];
    while (y > rows[i + 1][0]) i++;
    function sl(k) { // harmonic tangent, avoids overshoot
      if (k <= 0 || k >= n - 1) return k <= 0 ? (rows[1][col] - rows[0][col]) / (rows[1][0] - rows[0][0]) : (rows[n - 1][col] - rows[n - 2][col]) / (rows[n - 1][0] - rows[n - 2][0]);
      var a = (rows[k][col] - rows[k - 1][col]) / (rows[k][0] - rows[k - 1][0]), b = (rows[k + 1][col] - rows[k][col]) / (rows[k + 1][0] - rows[k][0]);
      return a * b <= 0 ? 0 : 2 * a * b / (a + b);
    }
    var y0 = rows[i][0], H = rows[i + 1][0] - y0, t = (y - y0) / H, t2 = t * t, t3 = t2 * t;
    return (2 * t3 - 3 * t2 + 1) * rows[i][col] + (t3 - 2 * t2 + t) * H * sl(i) + (3 * t2 - 2 * t3) * rows[i + 1][col] + (t3 - t2) * H * sl(i + 1);
  }
  function smoothPoly(pts) { // closed centripetal-ish curve; corners become organic
    var out = [], n = pts.length, S = 4;
    for (var i = 0; i < n; i++) {
      var a = pts[(i + n - 1) % n], b = pts[i], c = pts[(i + 1) % n], d = pts[(i + 2) % n];
      for (var s = 0; s < S; s++) {
        var t = s / S, q = [0, 0];
        for (var k = 0; k < 2; k++) {
          var m1 = (c[k] - a[k]) * 0.36, m2 = (d[k] - b[k]) * 0.36, t2 = t * t, t3 = t2 * t;
          q[k] = (2 * t3 - 3 * t2 + 1) * b[k] + (t3 - 2 * t2 + t) * m1 + (3 * t2 - 2 * t3) * c[k] + (t3 - t2) * m2;
        }
        out.push(q);
      }
    }
    return out;
  }
  function compile() {
    var parts = {};
    Object.keys(PART_DEF).forEach(function (name) {
      var def = PART_DEF[name], rows = def.rows, y0 = rows[0][0], y1 = rows[rows.length - 1][0], n = Math.ceil((y1 - y0) / LUT) + 2;
      var t = new Float32Array(n * 6);
      for (var i = 0; i < n; i++) for (var c = 0; c < 6; c++) t[i * 6 + c] = cubic(rows, c + 1, y0 + i * LUT);
      parts[name] = { y0: y0, y1: y1, n: n, t: t, R: def.R * D2R, patches: [], d: 0, raw: 0 };
    });
    P.forEach(function (p) {
      var part = parts[p.part], R = part.R, pts = smoothPoly(p.pts), m = pts.length, e = new Float32Array(m * 5);
      var u0 = 1e9, u1 = -1e9, v0 = 1e9, v1 = -1e9;
      pts.forEach(function (q) { q[0] *= R; u0 = Math.min(u0, q[0]); u1 = Math.max(u1, q[0]); v0 = Math.min(v0, q[1]); v1 = Math.max(v1, q[1]); });
      for (var i = 0; i < m; i++) {
        var a = pts[i], b = pts[(i + 1) % m], dx = b[0] - a[0], dy = b[1] - a[1];
        e.set([a[0], a[1], dx, dy, 1 / Math.max(1e-12, dx * dx + dy * dy)], i * 5);
      }
      var f = p.fib, pv = Array.isArray(f);
      part.patches.push({ L: p.id === null ? -1 : p.id ? IDS.indexOf(p.id) : BASE, h: p.h, w: p.w, e: e, m: m, u0: u0, u1: u1, v0: v0, v1: v1, uc: (u0 + u1) / 2,
        per: 360 * R, pu: pv ? f[0] * R : 0, pv: pv ? f[1] : 0, fan: pv, cs: Math.cos((pv ? 0 : f) * D2R), sn: Math.sin((pv ? 0 : f) * D2R) });
    });
    return parts;
  }

  /* ---------- the field ---------- */
  var FAR = 0.05;
  function sdPatch(q, u, v) {
    var ox = Math.max(q.u0 - u, u - q.u1, 0), oy = Math.max(q.v0 - v, v - q.v1, 0);
    if (ox > 0.02 || oy > 0.02) return FAR;
    var e = q.e, best = 1e9, inside = false;
    for (var i = 0, k = 0; i < q.m; i++, k += 5) {
      var ax = e[k], ay = e[k + 1], dx = e[k + 2], dy = e[k + 3], px = u - ax, py = v - ay;
      var t = (px * dx + py * dy) * e[k + 4]; t = t < 0 ? 0 : t > 1 ? 1 : t;
      var ex = px - dx * t, ey = py - dy * t, dd = ex * ex + ey * ey;
      if (dd < best) best = dd;
      if ((ay > v) !== (ay + dy > v) && u < dx * (v - ay) / dy + ax) inside = !inside;
    }
    best = Math.sqrt(best);
    return inside ? -best : best;
  }
  function smin(a, b, k) { var h = k - Math.abs(a - b); return h <= 0 ? Math.min(a, b) : Math.min(a, b) - h * h / (4 * k); }
  function ell(x, y, z, cx, cy, cz, rx, ry, rz) {
    x = (x - cx) / rx; y = (y - cy) / ry; z = (z - cz) / rz;
    var k0 = Math.sqrt(x * x + y * y + z * z); x /= rx; y /= ry; z /= rz;
    var k1 = Math.sqrt(x * x + y * y + z * z);
    return k1 < 1e-6 ? -Math.min(rx, ry, rz) : k0 * (k0 - 1) / k1;
  }
  function cone(x, y, z, a, b) { // a,b = [x,y,z,r]
    var dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2], px = x - a[0], py = y - a[1], pz = z - a[2];
    var t = (px * dx + py * dy + pz * dz) / (dx * dx + dy * dy + dz * dz); t = t < 0 ? 0 : t > 1 ? 1 : t;
    px -= dx * t; py -= dy * t; pz -= dz * t;
    return Math.sqrt(px * px + py * py + pz * pz) - (a[3] + (b[3] - a[3]) * t);
  }
  // fingers: base, middle, tip (hand hangs, palm to the thigh, thumb forward)
  var FINGERS = [
    [[0.345, 0.802, 0.052, 0.0100], [0.344, 0.762, 0.056, 0.0094], [0.334, 0.728, 0.054, 0.0080]],
    [[0.348, 0.798, 0.032, 0.0104], [0.347, 0.752, 0.034, 0.0098], [0.335, 0.714, 0.032, 0.0082]],
    [[0.348, 0.800, 0.011, 0.0100], [0.346, 0.756, 0.011, 0.0094], [0.334, 0.720, 0.010, 0.0080]],
    [[0.346, 0.808, -0.009, 0.0092], [0.343, 0.772, -0.011, 0.0084], [0.334, 0.744, -0.011, 0.0074]]];
  var THUMB = [[0.334, 0.872, 0.040, 0.0140], [0.327, 0.832, 0.066, 0.0120], [0.322, 0.792, 0.074, 0.0090]];
  var TOES = [[0.122, 0.018, 0.166, 0.0170], [0.144, 0.015, 0.164, 0.0130], [0.161, 0.014, 0.154, 0.0120], [0.176, 0.013, 0.141, 0.0115], [0.189, 0.012, 0.126, 0.0110]];

  function makeField() {
    var parts = compile(), torso = parts.torso, arm = parts.arm, leg = parts.leg;
    var S = new Float64Array(NL), U = new Float64Array(NL); // per-label ownership score, fibre coordinate

    function evalPart(p, x, y, z, want) {
      var yy = y < p.y0 ? p.y0 : y > p.y1 ? p.y1 : y, f = (yy - p.y0) / LUT, i = f | 0; f -= i;
      var t = p.t, a = i * 6, b = a + 6, g = 1 - f;
      var lx = x - (t[a] * g + t[b] * f), lz = z - (t[a + 1] * g + t[b + 1] * f);
      var rx = lx > 0 ? t[a + 2] * g + t[b + 2] * f : t[a + 3] * g + t[b + 3] * f;
      var rz = lz > 0 ? t[a + 4] * g + t[b + 4] * f : t[a + 5] * g + t[b + 5] * f;
      var nx = lx / rx, nz = lz / rz, q = Math.sqrt(nx * nx + nz * nz), r = Math.sqrt(lx * lx + lz * lz);
      var raw = q < 1e-4 ? -Math.min(rx, rz) : r - r / q;
      if (y < p.y0) raw = Math.max(raw, p.y0 - y); else if (y > p.y1) raw = Math.max(raw, y - p.y1);
      if (raw > 0.09 || raw < -0.05) { if (want) p.d = raw; return raw; }
      var phi = Math.atan2(nx, nz) / D2R * p.R, disp = 0, mass = 0, L = p.patches, k, s, u, c;
      if (want) for (k = 0; k < L.length; k++) L[k].s = FAR;
      for (k = 0; k < L.length; k++) {
        c = L[k];
        if (y < c.v0 - 0.02 || y > c.v1 + 0.02) continue;
        u = phi; if (u - c.uc > c.per / 2) u -= c.per; else if (c.uc - u > c.per / 2) u += c.per;
        s = sdPatch(c, u, y);
        if (want) { c.s = s; c.u = u; }
        if (s < 0) { s = 1 + s / c.w; if (s < 0) s = 0; s = c.h * (1 - s * s); if (c.L < 0) mass += s; else if (s > disp) disp = s; }
      }
      raw -= disp + mass;
      if (want) {
        for (k = 0; k < L.length; k++) {
          c = L[k]; if (c.L < 0 || c.s >= FAR) continue;
          s = raw + 0.4 * (c.s < -0.03 ? -0.03 : c.s) - (c.L === BASE ? 0 : 0.0012);
          if (s < S[c.L]) {
            S[c.L] = s;
            U[c.L] = c.fan ? Math.atan2(y - c.pv, c.u - c.pu) * 0.09 : c.u * c.cs + y * c.sn;
          }
        }
        if (raw + 0.0016 < S[BASE]) S[BASE] = raw + 0.0016;
      }
      return raw;
    }
    function base(d) { if (d < S[BASE]) S[BASE] = d; }

    function field(x, y, z, want) {
      if (x < 0) x = -x;
      if (want) for (var i = 0; i < NL; i++) { S[i] = 1; U[i] = 0; }
      var d = 1, e, g;
      if (y > 0.76 && y < 1.74) d = evalPart(torso, x, y, z, want);
      if (y < 1.08) {
        e = evalPart(leg, x, y, z, want); d = smin(d, e, 0.022);
        if (y > 0.74) {
          g = ell(x, y, z, 0.070, 0.898, -0.058, 0.077, 0.088, 0.064);
          g = smin(g, ell(x, y, z, 0.104, 0.940, -0.046, 0.068, 0.072, 0.060), 0.04);
          if (want) { S[23] = g - 0.004; U[23] = x * 0.75 + y * 0.66; }
          d = smin(d, g, 0.022);
        }
      }
      if (y < 0.16) {
        e = cone(x, y, z, [0.126, 0.036, -0.048, 0.034], [0.127, 0.090, -0.020, 0.030]);
        e = smin(e, cone(x, y, z, [0.126, 0.070, 0.000, 0.034], [0.124, 0.026, 0.120, 0.026]), 0.02);
        e = smin(e, cone(x, y, z, [0.132, 0.045, -0.020, 0.032], [0.166, 0.020, 0.095, 0.022]), 0.02);
        g = 1; for (i = 0; i < 5; i++) { var T = TOES[i]; g = Math.min(g, cone(x, y, z, T, [T[0] - 0.004, 0.022, T[2] - 0.05, T[3]])); }
        e = smin(e, g, 0.012);
        if (want) base(e);
        d = smin(d, e, 0.015);
        d = Math.max(d, 0.004 - y);
      }
      if (x > 0.09 && y > 0.68 && y < 1.56) {
        if (y > 0.80) { e = evalPart(arm, x, y, z, want); d = smin(d, e, y > 1.3 ? 0.030 : y > 1.2 ? 0.001 + (y - 1.2) * 0.29 : 0.001); }
        if (y < 0.94 && x > 0.24) {
          e = ell(x, y, z, 0.340, 0.842, 0.022, 0.0185, 0.056, 0.042);
          e = smin(e, cone(x, y, z, [0.334, 0.880, 0.020, 0.0195], [0.344, 0.815, 0.022, 0.014]), 0.02);
          e = smin(e, Math.min(cone(x, y, z, THUMB[0], THUMB[1]), cone(x, y, z, THUMB[1], THUMB[2])), 0.012);
          for (i = 0; i < 4; i++) { var F = FINGERS[i]; e = smin(e, Math.min(cone(x, y, z, F[0], F[1]), cone(x, y, z, F[1], F[2])), 0.004); }
          if (want) base(e);
          d = smin(d, e, 0.012);
        }
      }
      if (y > 1.40 && y < 1.66) {
        e = cone(x, y, z, [0.014, 1.450, 0.034, 0.008], [0.053, 1.625, -0.020, 0.012]);
        g = cone(x, y, z, [0.016, 1.450, 0.044, 0.010], [0.095, 1.462, 0.032, 0.007]);
        g = Math.min(g, cone(x, y, z, [0.095, 1.462, 0.032, 0.007], [0.165, 1.478, -0.006, 0.008]));
        if (want) base(Math.min(e, g) + 0.002);
        d = smin(smin(d, e, 0.014), g, 0.014);
      }
      if (y > 1.50) {
        e = ell(x, y, z, 0, 1.706, -0.014, 0.077, 0.096, 0.094);                                   // skull
        e = smin(e, ell(x, y, z, 0, 1.640, 0.022, 0.060, 0.074, 0.066), 0.03);                      // face
        e = smin(e, cone(x, y, z, [0.0, 1.578, 0.062, 0.018], [0.044, 1.622, 0.004, 0.020]), 0.03); // jaw line
        e = smin(e, cone(x, y, z, [0, 1.722, 0.074, 0.011], [0.030, 1.718, 0.064, 0.012]), 0.014);  // brow
        e = -smin(-e, ell(x, y, z, 0.030, 1.697, 0.092, 0.017, 0.011, 0.016), 0.014);               // eye socket
        e = smin(e, cone(x, y, z, [0, 1.706, 0.081, 0.006], [0, 1.664, 0.100, 0.0105]), 0.010);     // nose
        e = smin(e, ell(x, y, z, 0, 1.628, 0.078, 0.026, 0.0075, 0.011), 0.010);                    // mouth
        e = smin(e, ell(x, y, z, 0.079, 1.682, -0.014, 0.009, 0.029, 0.017), 0.006);                // ear
        if (want) base(e - 0.004);
        d = smin(d, e, 0.018);
      }
      return d;
    }
    return { f: field, S: S, U: U };
  }

  /* ---------- meshing ---------- */
  function buildMeshData() {
    var F = makeField(), f = F.f, h = CELL;
    var X0 = -h / 2, Y0 = -0.012, Z0 = -0.20, nx = Math.ceil(0.40 / h) + 2, ny = Math.ceil(1.835 / h) + 2, nz = Math.ceil(0.41 / h) + 2;
    var B = 4, sx = nx, sxy = nx * ny, val = new Float32Array(nx * ny * nz).fill(1), vid = new Int32Array(nx * ny * nz).fill(-1);
    var i, j, k, a, bx, by, bz, act = [];
    // sparse sampling: only blocks near the surface
    for (bz = 0; bz < nz; bz += B) for (by = 0; by < ny; by += B) for (bx = 0; bx < nx; bx += B) {
      var c = f(X0 + (bx + B / 2) * h, Y0 + (by + B / 2) * h, Z0 + (bz + B / 2) * h, false);
      if (c > 0.075) continue;
      var deep = c < -0.075;
      if (!deep) act.push(bx, by, bz);
      for (k = bz; k < Math.min(nz, bz + B); k++) for (j = by; j < Math.min(ny, by + B); j++) for (i = bx; i < Math.min(nx, bx + B); i++)
        val[i + j * sx + k * sxy] = deep ? -1 : f(X0 + i * h, Y0 + j * h, Z0 + k * h, false);
    }
    var pos = [], nor = [], ao = [], sc = new Float64Array(26000 * NL), fib = new Float32Array(26000 * NL), lab = [], gap = [];
    var E = 0.0022, tmpS = new Float64Array(NL), gs = [new Float64Array(NL), new Float64Array(NL), new Float64Array(NL), new Float64Array(NL)];
    var TET = [[1, 1, 1], [1, -1, -1], [-1, 1, -1], [-1, -1, 1]];
    function room(a, id) { if ((id + 1) * NL <= a.length) return a; var b = new a.constructor(a.length * 2); b.set(a); return b; }
    function addVertex(x, y, z, mid, force) { // projects to the surface, stores everything a vertex needs
      var it, q, gx, gy, gz, v, l, n;
      for (it = force ? 1 : 0; it < 3; it++) { // cut points already lie almost on the surface
        gx = gy = gz = 0; var sum = 0;
        for (q = 0; q < 4; q++) {
          v = f(x + TET[q][0] * E, y + TET[q][1] * E, z + TET[q][2] * E, it === 2);
          sum += v; gx += v * TET[q][0]; gy += v * TET[q][1]; gz += v * TET[q][2];
          if (it === 2) gs[q].set(F.S);
        }
        gx /= 4 * E; gy /= 4 * E; gz /= 4 * E; if (mid) gx = 0;
        l = Math.sqrt(gx * gx + gy * gy + gz * gz) || 1;
        if (it < 2) {
          var st = sum / 4 / l; st = st > h * 0.7 ? h * 0.7 : st < -h * 0.7 ? -h * 0.7 : st;
          x -= gx / l * st; y -= gy / l * st; z -= gz / l * st;
          if (mid) x = 0; else if (x < 0.0004) x = 0.0004;
        }
      }
      gx /= l; gy /= l; gz /= l;
      var id = pos.length / 3;
      f(x, y, z, true); tmpS.set(F.S);
      var b1 = 0, b2 = -1;
      for (n = 1; n < NL; n++) if (tmpS[n] < tmpS[b1]) b1 = n;
      for (n = 0; n < NL; n++) if (n !== b1 && tmpS[n] < 0.9 && (b2 < 0 || tmpS[n] < tmpS[b2])) b2 = n;
      var gd = 0.05;
      if (force) gd = 0;
      else if (b2 >= 0) { // distance to the nearest muscle border
        var hx = 0, hy = 0, hz = 0;
        for (q = 0; q < 4; q++) { v = gs[q][b2] - gs[q][b1]; if (v > 0.5) v = 0; hx += v * TET[q][0]; hy += v * TET[q][1]; hz += v * TET[q][2]; }
        l = Math.sqrt(hx * hx + hy * hy + hz * hz) / (4 * E);
        gd = Math.min(0.05, (tmpS[b2] - tmpS[b1]) / Math.max(0.15, l));
      }
      sc = room(sc, id); fib = room(fib, id); sc.set(tmpS, id * NL); fib.set(F.U, id * NL);
      var o1 = f(x + gx * 0.010, y + gy * 0.010, z + gz * 0.010, false) / 0.010, o2 = f(x + gx * 0.035, y + gy * 0.035, z + gz * 0.035, false) / 0.035;
      pos.push(x, y, z); nor.push(gx, gy, gz); lab.push(b1); gap.push(gd);
      ao.push(Math.max(0, Math.min(1, 0.55 * o1 + 0.45 * o2)));
      return id;
    }
    // one vertex per crossed cell
    var CE = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]], cv = new Float32Array(8);
    var cells = [];
    for (a = 0; a < act.length; a += 3) for (k = act[a + 2]; k < Math.min(nz - 1, act[a + 2] + B); k++) for (j = act[a + 1]; j < Math.min(ny - 1, act[a + 1] + B); j++) for (i = act[a]; i < Math.min(nx - 1, act[a] + B); i++) {
      var o = i + j * sx + k * sxy, m = 0, q;
      for (q = 0; q < 8; q++) { cv[q] = val[o + (q & 1) + (q >> 1 & 1) * sx + (q >> 2) * sxy]; if (cv[q] < 0) m |= 1 << q; }
      if (m === 0 || m === 255) continue;
      var px = 0, py = 0, pz = 0, cnt = 0;
      for (q = 0; q < 12; q++) {
        var e0 = CE[q][0], e1 = CE[q][1], v0 = cv[e0], v1 = cv[e1];
        if ((v0 < 0) === (v1 < 0)) continue;
        var t = v0 / (v0 - v1);
        px += (e0 & 1) + t * ((e1 & 1) - (e0 & 1)); py += (e0 >> 1 & 1) + t * ((e1 >> 1 & 1) - (e0 >> 1 & 1)); pz += (e0 >> 2) + t * ((e1 >> 2) - (e0 >> 2)); cnt++;
      }
      vid[o] = addVertex(i === 0 ? 0 : X0 + (i + px / cnt) * h, Y0 + (j + py / cnt) * h, Z0 + (k + pz / cnt) * h, i === 0, false);
      cells.push(i, j, k);
    }
    // quads around crossed grid edges
    var tris = [];
    function d2(p, q) { var x = pos[p * 3] - pos[q * 3], y = pos[p * 3 + 1] - pos[q * 3 + 1], z = pos[p * 3 + 2] - pos[q * 3 + 2]; return x * x + y * y + z * z; }
    function tri(p, q, r) { // orient by the smooth normal
      var ax = pos[q * 3] - pos[p * 3], ay = pos[q * 3 + 1] - pos[p * 3 + 1], az = pos[q * 3 + 2] - pos[p * 3 + 2];
      var bx = pos[r * 3] - pos[p * 3], by = pos[r * 3 + 1] - pos[p * 3 + 1], bz = pos[r * 3 + 2] - pos[p * 3 + 2];
      var cx = ay * bz - az * by, cy = az * bx - ax * bz, cz = ax * by - ay * bx;
      if (cx * cx + cy * cy + cz * cz < 1e-16) return;
      tris.push(p, q, r);
    }
    function quad(p, q, r, s, flip) {
      if (p < 0 || q < 0 || r < 0 || s < 0) return;
      if (flip) { var w = q; q = s; s = w; }
      if (d2(p, r) < d2(q, s)) { tri(p, q, r); tri(p, r, s); } else { tri(p, q, s); tri(q, r, s); }
    }
    for (a = 0; a < cells.length; a += 3) {
      i = cells[a]; j = cells[a + 1]; k = cells[a + 2]; o = i + j * sx + k * sxy;
      var s0 = val[o] < 0;
      if (j && k && s0 !== val[o + 1] < 0) quad(vid[o], vid[o - sx], vid[o - sx - sxy], vid[o - sxy], !s0);
      if (i && k && s0 !== val[o + sx] < 0) quad(vid[o], vid[o - sxy], vid[o - sxy - 1], vid[o - 1], !s0);
      if (i && j && s0 !== val[o + sxy] < 0) quad(vid[o], vid[o - 1], vid[o - 1 - sx], vid[o - sx], !s0);
    }
    // cut triangles along muscle borders
    var out = [], cut = {};
    for (i = 0; i < NL; i++) out.push([]);
    function split(p, q) {
      var key = p < q ? p * 1e6 + q : q * 1e6 + p; if (cut[key] !== undefined) return cut[key];
      var A = lab[p], C = lab[q], dp = sc[p * NL + C] - sc[p * NL + A], dq = sc[q * NL + A] - sc[q * NL + C];
      if (dp > 0.5) dp = dq; if (dq > 0.5) dq = dp;
      var t = dp / (dp + dq || 1); t = t < 0.1 ? 0.1 : t > 0.9 ? 0.9 : t !== t ? 0.5 : t;
      var x = pos[p * 3] + (pos[q * 3] - pos[p * 3]) * t, mid = pos[p * 3] === 0 && pos[q * 3] === 0;
      return cut[key] = addVertex(x, pos[p * 3 + 1] + (pos[q * 3 + 1] - pos[p * 3 + 1]) * t, pos[p * 3 + 2] + (pos[q * 3 + 2] - pos[p * 3 + 2]) * t, mid, true);
    }
    for (a = 0; a < tris.length; a += 3) {
      var p0 = tris[a], p1 = tris[a + 1], p2 = tris[a + 2], l0 = lab[p0], l1 = lab[p1], l2 = lab[p2];
      if (l0 === l1 && l1 === l2) { out[l0].push(p0, p1, p2); continue; }
      if (l0 !== l1 && l1 !== l2 && l0 !== l2) {
        var c0 = split(p0, p1), c1 = split(p1, p2), c2 = split(p2, p0);
        var cc = addVertex((pos[p0 * 3] + pos[p1 * 3] + pos[p2 * 3]) / 3, (pos[p0 * 3 + 1] + pos[p1 * 3 + 1] + pos[p2 * 3 + 1]) / 3, (pos[p0 * 3 + 2] + pos[p1 * 3 + 2] + pos[p2 * 3 + 2]) / 3, false, true);
        out[l0].push(p0, c0, cc, p0, cc, c2); out[l1].push(p1, c1, cc, p1, cc, c0); out[l2].push(p2, c2, cc, p2, cc, c1); continue;
      }
      while (l1 !== l2) { var w = p0; p0 = p1; p1 = p2; p2 = w; w = l0; l0 = l1; l1 = l2; l2 = w; } // p0 is the odd one
      var m1 = split(p0, p1), m2 = split(p2, p0);
      out[l0].push(p0, m1, m2); out[l1].push(m1, p1, p2, m1, p2, m2);
    }
    // cut along the segment planes; every cut also yields its cap outline
    function lerpVertex(p, q, t) {
      var id = pos.length / 3, u = 1 - t, x, y, z, l;
      pos.push(pos[p * 3] * u + pos[q * 3] * t, pos[p * 3 + 1] * u + pos[q * 3 + 1] * t, pos[p * 3 + 2] * u + pos[q * 3 + 2] * t);
      x = nor[p * 3] * u + nor[q * 3] * t; y = nor[p * 3 + 1] * u + nor[q * 3 + 1] * t; z = nor[p * 3 + 2] * u + nor[q * 3 + 2] * t; l = Math.sqrt(x * x + y * y + z * z) || 1;
      nor.push(x / l, y / l, z / l); gap.push(gap[p] * u + gap[q] * t); ao.push(ao[p] * u + ao[q] * t);
      fib = room(fib, id); for (var n = 0; n < NL; n++) fib[id * NL + n] = fib[p * NL + n] * u + fib[q * NL + n] * t;
      return id;
    }
    function isArm(v) { var x = pos[v * 3], y = pos[v * 3 + 1]; return y < 1.235 ? x > 0.2 : x + ARMHOLE[3] * y > ARMHOLE[5]; }
    // pieces: [label, segment above-part, triangles]; first the armhole, then the trunk planes and the arm planes
    var pieces = out.map(function (idx, L) { return { L: L, s: HEAD, t: idx }; }), caps = [];
    function slice(cutDef, applies, top, rest) {
      var A = cutDef[2], Bb = cutDef[3], C = cutDef[4], D = cutDef[5], nl = Math.sqrt(A * A + Bb * Bb + C * C), g = {}, made = {}, next = new Map(), res = [];
      A /= nl; Bb /= nl; C /= nl; D /= nl;
      function side(v) {
        var q = g[v]; if (q !== undefined) return q;
        q = A * pos[v * 3] + Bb * pos[v * 3 + 1] + C * pos[v * 3 + 2] - D;
        if (cutDef === ARMHOLE && pos[v * 3 + 1] < 1.235) return g[v] = isArm(v) ? 1 : -1;
        if (Math.abs(q) < 0.0028) { // pull near vertices onto the plane, no slivers
          if (pos[v * 3] === 0) { pos[v * 3 + 1] -= q * Bb; pos[v * 3 + 2] -= q * C; } else { pos[v * 3] -= q * A; pos[v * 3 + 1] -= q * Bb; pos[v * 3 + 2] -= q * C; }
          q = 0;
        }
        return g[v] = q;
      }
      function cutE(p, q) { var k = p < q ? p * 1e6 + q : q * 1e6 + p; if (made[k] === undefined) { made[k] = lerpVertex(p, q, g[p] / (g[p] - g[q])); g[made[k]] = 0; } return made[k]; }
      function edge(p, q) { if (g[p] === 0 && g[q] === 0) { if (next.get(q) === p) next.delete(q); else next.set(p, q); } }
      pieces.forEach(function (pc) {
        if (!applies(pc)) { res.push(pc); return; }
        var up = [], dn = [], t = pc.t;
        function add(list, p, q, r) { if (p === q || q === r || p === r) return; list.push(p, q, r); if (list === up) { edge(p, q); edge(q, r); edge(r, p); } }
        for (var i = 0; i < t.length; i += 3) {
          var p = t[i], q = t[i + 1], r = t[i + 2], a = side(p), b = side(q), c = side(r), w;
          if (a >= 0 && b >= 0 && c >= 0 && a + b + c > 0) { add(up, p, q, r); continue; }
          if (a <= 0 && b <= 0 && c <= 0) { dn.push(p, q, r); continue; }
          if (a === 0 || b === 0 || c === 0) { // one vertex on the plane
            while (a !== 0) { w = p; p = q; q = r; r = w; w = a; a = b; b = c; c = w; }
            w = cutE(q, r); if (b > 0) { add(up, p, q, w); dn.push(p, w, r); } else { dn.push(p, q, w); add(up, p, w, r); } continue;
          }
          while ((b > 0) !== (c > 0)) { w = p; p = q; q = r; r = w; w = a; a = b; b = c; c = w; } // p alone on its side
          var e1 = cutE(p, q), e2 = cutE(r, p);
          if (a > 0) { add(up, p, e1, e2); dn.push(e1, q, r, e1, r, e2); } else { dn.push(p, e1, e2); add(up, e1, q, r); add(up, e1, r, e2); }
        }
        if (up.length) res.push({ L: pc.L, s: top, t: up });
        if (dn.length) res.push({ L: pc.L, s: rest, t: dn });
      });
      pieces = res;
      // chain the outline into loops, fan each from its middle
      var cap = { p: [], i: [], d: [] }, starts = new Set(next.keys());
      next.forEach(function (v) { starts.delete(v); });
      function walk(v0) {
        var loop = [v0], v = next.get(v0), open = true; next.delete(v0);
        while (v !== undefined) { if (v === v0) { open = false; break; } loop.push(v); var w = next.get(v); next.delete(v); v = w; }
        if (loop.length < 6) return;
        var c = [0, 0, 0], k, m = loop.length, base = cap.p.length / 3, R = 1;
        loop.forEach(function (v) { for (k = 0; k < 3; k++) c[k] += pos[v * 3 + k] / m; });
        if (open) { c[2] = (pos[loop[0] * 3 + 2] + pos[loop[m - 1] * 3 + 2]) / 2; c[0] = 0; c[1] = (pos[loop[0] * 3 + 1] + pos[loop[m - 1] * 3 + 1]) / 2; }
        loop.forEach(function (v) { R = Math.min(R, Math.hypot(pos[v * 3] - c[0], pos[v * 3 + 1] - c[1], pos[v * 3 + 2] - c[2])); });
        cap.p.push(c[0], c[1], c[2]); cap.d.push(R);
        loop.forEach(function (v) { cap.p.push(pos[v * 3], pos[v * 3 + 1], pos[v * 3 + 2]); cap.d.push(0); });
        for (k = 0; k < (open ? m - 1 : m); k++) cap.i.push(base, base + 1 + (k + 1) % m, base + 1 + k);
      }
      Array.from(starts).forEach(function (v) { if (next.has(v)) walk(v); });
      while (next.size) walk(next.keys().next().value);
      if (cutDef !== ARMHOLE) caps.push({ a: cutDef[0], b: cutDef[1], n: [A, Bb, C], p: cap.p, i: cap.i, d: cap.d });
    }
    slice(ARMHOLE, function () { return true; }, SHOULDER, HEAD);
    CUTS.forEach(function (c) { slice(c, function (pc) { return pc.s === c[0]; }, c[0], c[1]); });
    // per label geometry, triangles sorted by segment, mirrored
    var total = 0, meshes = out.map(function (_, L) {
      var mine = pieces.filter(function (p) { return p.L === L; }).sort(function (a, b) { return a.s - b.s; });
      var map = new Map(), n = 0, list = [], cnt = 0, at = 0, start = new Array(NSEG + 1).fill(0);
      mine.forEach(function (pc) { cnt += pc.t.length; pc.t.forEach(function (v) { var k = v * NSEG + pc.s; if (!map.has(k)) { map.set(k, n++); list.push(k); } }); });
      var Pp = new Float32Array(n * 6), N = new Float32Array(n * 6), D = new Float32Array(n * 8), ii = n * 2 > 65535 ? new Uint32Array(cnt * 2) : new Uint16Array(cnt * 2);
      list.forEach(function (k, i) {
        var sg0 = k % NSEG, v = (k - sg0) / NSEG;
        for (var s = 0; s < 2; s++) {
          var o = (i + s * n) * 3, sg = s ? -1 : 1, o4 = (i + s * n) * 4;
          Pp[o] = pos[v * 3] * sg; Pp[o + 1] = pos[v * 3 + 1]; Pp[o + 2] = pos[v * 3 + 2];
          N[o] = nor[v * 3] * sg; N[o + 1] = nor[v * 3 + 1]; N[o + 2] = nor[v * 3 + 2];
          D[o4] = gap[v]; D[o4 + 1] = ao[v]; D[o4 + 2] = fib[v * NL + L]; D[o4 + 3] = sg0;
        }
      });
      for (var s = 0; s < NSEG; s++) {
        start[s] = at;
        mine.forEach(function (pc) {
          if (pc.s !== s) return;
          for (var m = 0; m < 2; m++) for (var i = 0; i < pc.t.length; i += 3) {
            var a = map.get(pc.t[i] * NSEG + s), b = map.get(pc.t[i + 1] * NSEG + s), c = map.get(pc.t[i + 2] * NSEG + s);
            ii[at++] = a + m * n; ii[at++] = (m ? c : b) + m * n; ii[at++] = (m ? b : c) + m * n;
          }
        });
      }
      start[NSEG] = at; total += cnt * 2 / 3;
      return { p: Pp, n: N, d: D, i: ii, seg: start };
    });
    caps.forEach(function (c) { // mirror; both faces are drawn, so winding only has to be consistent
      var n = c.p.length / 3, ni = c.i.length, i, p = new Float32Array(n * 6), N = new Float32Array(n * 6), d = new Float32Array(n * 2), ix = new Uint16Array(ni * 2);
      for (i = 0; i < n * 2; i++) {
        var v = i % n, sg = i < n ? 1 : -1;
        p.set([c.p[v * 3] * sg, c.p[v * 3 + 1], c.p[v * 3 + 2]], i * 3); N.set([c.n[0] * sg, c.n[1], c.n[2]], i * 3); d[i] = c.d[v];
      }
      for (i = 0; i < ni; i += 3) ix.set([c.i[i], c.i[i + 1], c.i[i + 2]], i), ix.set([c.i[i] + n, c.i[i + 2] + n, c.i[i + 1] + n], ni + i);
      c.p = p; c.nn = N; c.d = d; c.i = ix;
    });
    // which share of each muscle faces the camera, from slightly left of front and of back
    var face = {}, dirs = [[Math.sin(YAW34), Math.cos(YAW34)], [Math.sin(Math.PI + YAW34), Math.cos(Math.PI + YAW34)]];
    IDS.forEach(function (id, L) {
      var g = meshes[L], w = [0, 0], tot = 0;
      for (var i = 0; i < g.p.length; i += 3) { tot++; for (var k = 0; k < 2; k++) w[k] += Math.max(0, g.n[i] * dirs[k][0] + g.n[i + 2] * dirs[k][1]); }
      face[id] = [w[0] / tot, w[1] / tot];
    });
    return { meshes: meshes, triangles: total, caps: caps, face: face };
  }
  var YAW34 = -0.42; // resting three-quarter angle
  var cache = null;

  /* ---------- viewer ---------- */
  // levels rise evenly in lightness (light theme: darker = more, dark theme: brighter = more), so they survive red-green colour blindness
  var COLORS = {
    light: { levels: ['#d3d7dd', '#ffc48a', '#f58a35', '#cf4417', '#7a1410'], base: '#e4e2df', line: '#43312f', select: '#14161a', dim: '#eceded', ghost: '#dfe1e5', rim: '#ffffff', cut: '#8f949d',
      hemi: ['#ffffff', '#b9b4b0', 2.05], key: 1.75, fill: 0.35, rimI: 0.7 },
    dark: { levels: ['#363b44', '#a2482c', '#dc6420', '#ffa23a', '#ffdc52'], base: '#33363d', line: '#08090b', select: '#ffffff', dim: '#191b1f', ghost: '#2f333b', rim: '#ffffff', cut: '#767e8c',
      hemi: ['#e8ecff', '#3b3a40', 1.9], key: 2.0, fill: 0.35, rimI: 2.4 }
  };
  function levelOf(v) { return v >= 20 ? 4 : v >= 10 ? 3 : v >= 4 ? 2 : v >= 0.25 ? 1 : 0; }

  function stub(container, msg) {
    try {
      var d = document.createElement('div');
      d.className = 'body3d-msg'; d.setAttribute('role', 'status');
      d.style.cssText = 'display:flex;align-items:center;justify-content:center;height:100%;min-height:160px;padding:24px;text-align:center;font-size:15px;line-height:1.5;opacity:.75';
      d.textContent = msg; container.appendChild(d);
    } catch (e) { }
    var n = function () { };
    return { ok: false, setValues: n, setParts: n, setPalette: n, setTheme: n, select: n, view: n, bestView: function () { return 'front'; }, snapshot: function () { return ''; }, resize: n, pause: n, resume: n, dispose: function () { if (d && d.parentNode) d.parentNode.removeChild(d); } };
  }

  function create(container, opts) {
    opts = opts || {};
    var renderer = null;
    try {
      if (typeof THREE === 'undefined') return stub(container, '3D 화면을 불러오지 못했어요. 인터넷 연결을 확인해 주세요.');
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'low-power' });
      return start(container, opts, renderer);
    } catch (e) {
      if (typeof console !== 'undefined') console.warn('Body3D', e);
      if (renderer) { try { renderer.dispose(); if (renderer.domElement.parentNode) renderer.domElement.parentNode.removeChild(renderer.domElement); } catch (e2) { } }
      return stub(container, '이 기기에서는 3D 몸을 볼 수 없어요. 아래 목록으로 확인해 주세요.');
    }
  }

  function start(container, opts, renderer) {
    if (!cache) cache = buildMeshData();
    var el = renderer.domElement, scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(26, 1, 0.1, 20);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setClearColor(0, 0);
    el.style.cssText = 'display:block;width:100%;height:100%;touch-action:pan-y;outline:none;-webkit-user-select:none;user-select:none;-webkit-tap-highlight-color:transparent';
    el.setAttribute('role', 'img'); el.setAttribute('aria-label', '근육별 자극을 색으로 보여주는 3D 몸');
    container.appendChild(el);

    var hemi = new THREE.HemisphereLight(), key = new THREE.DirectionalLight(), fill = new THREE.DirectionalLight(), rim = new THREE.DirectionalLight(), rim2 = new THREE.DirectionalLight();
    // lights ride with the camera so front and back are lit alike
    var rig = new THREE.Group(); rig.add(key, fill, rim, rim2, key.target, fill.target, rim.target, rim2.target);
    key.position.set(-1.3, 1.9, 2.0); fill.position.set(2.2, 0.2, 1.6); rim.position.set(2.2, 1.0, -1.8); rim2.position.set(-2.2, 0.6, -1.8);
    scene.add(hemi, rig);

    var showArr = new Float32Array(NSEG).fill(1);
    var shared = { uSeam: { value: new THREE.Color() }, uOutline: { value: new THREE.Color() }, uDimC: { value: new THREE.Color() }, uRim: { value: new THREE.Color() }, uShow: { value: showArr } };
    function material(isBase) {
      var m = new THREE.MeshStandardMaterial({ roughness: isBase ? 0.75 : 0.56, metalness: 0 });
      var u = { uSel: { value: 0 }, uDim: { value: 0 }, uMus: { value: isBase ? 0 : 1 }, uQuiet: { value: 0 } };
      m.userData.u = u;
      m.onBeforeCompile = function (s) {
        s.uniforms.uSel = u.uSel; s.uniforms.uDim = u.uDim; s.uniforms.uMus = u.uMus;
        s.uniforms.uQuiet = u.uQuiet; s.uniforms.uRim = shared.uRim; s.uniforms.uShow = shared.uShow;
        s.uniforms.uSeam = shared.uSeam; s.uniforms.uOutline = shared.uOutline; s.uniforms.uDimC = shared.uDimC;
        s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aInfo; varying vec3 vInfo; varying float vShow; uniform float uShow[' + NSEG + '];')
          .replace('#include <begin_vertex>', '#include <begin_vertex>\nvInfo = aInfo.xyz; vShow = uShow[int(aInfo.w + 0.5)];');
        s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vInfo; varying float vShow; uniform float uSel, uDim, uMus, uQuiet; uniform vec3 uSeam, uOutline, uDimC, uRim;')
          .replace('#include <color_fragment>', [
            '#include <color_fragment>',
            // parts dissolve in and out
            'if (vShow < 0.999 && fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) >= vShow) discard;',
            'float px = fwidth(vInfo.x);',
            // fine muscle fibres, faded out before they alias
            'float fw = fwidth(vInfo.z) * 900.0;',
            'float fibre = sin(vInfo.z * 900.0) * 0.5 + sin(vInfo.z * 1570.0 + 1.3) * 0.3;',
            'diffuseColor.rgb *= 1.0 + uMus * 0.055 * fibre * (1.0 - smoothstep(0.7, 2.2, fw)) * smoothstep(0.002, 0.012, vInfo.x);',
            'diffuseColor.rgb *= mix(0.52, 1.0, smoothstep(0.15, 0.95, vInfo.y));',
            'float seam = 1.0 - smoothstep(0.0009, 0.0022 + px, vInfo.x);',
            'diffuseColor.rgb = mix(diffuseColor.rgb, uSeam, seam * 0.82 * (1.0 - 0.72 * uQuiet));',
            'diffuseColor.rgb = mix(diffuseColor.rgb, uDimC, uDim);'].join('\n'))
          .replace('#include <opaque_fragment>', [
            'float edge = uSel * (1.0 - smoothstep(0.0030, 0.0036 + px, vInfo.x));',
            'outgoingLight = mix(outgoingLight * (1.0 + 0.16 * uSel), uOutline, edge);',
            'float fres = 1.0 - abs(dot(normalize(vNormal), normalize(vViewPosition)));',
            'if (uQuiet > 1.5) { outgoingLight = mix(outgoingLight, uRim, 0.7 * fres * fres); diffuseColor.a = mix(0.26, 0.85, pow(fres, 2.2)); }',
            '#include <opaque_fragment>'].join('\n'));
      };
      return m;
    }
    var meshes = {}, list = [], figure = new THREE.Group();
    cache.meshes.forEach(function (g, i) {
      if (!g.i.length) return;
      var geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(g.p, 3)); geo.setAttribute('normal', new THREE.BufferAttribute(g.n, 3));
      geo.setAttribute('aInfo', new THREE.BufferAttribute(g.d, 4)); geo.setIndex(new THREE.BufferAttribute(g.i, 1)); geo.computeBoundingSphere();
      var m = new THREE.Mesh(geo, material(i === BASE)), id = i === BASE ? '_base' : IDS[i];
      m.name = id; m.userData = { mat: m.material, seg: g.seg, geo: geo }; meshes[id] = m; list.push(m); figure.add(m);
    });
    function capMaterial() {
      var m = new THREE.MeshStandardMaterial({ roughness: 0.85, metalness: 0, side: THREE.DoubleSide });
      m.onBeforeCompile = function (s) {
        s.uniforms.uRim = shared.uCut;
        s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float aEdge; varying float vEdge;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvEdge = aEdge;');
        s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vEdge; uniform vec3 uRim;')
          .replace('#include <opaque_fragment>', 'float ep = min(fwidth(vEdge), 0.004); outgoingLight = mix(uRim, outgoingLight, smoothstep(0.0022, 0.0030 + ep, vEdge));\n#include <opaque_fragment>');
      };
      return m;
    }
    shared.uCut = { value: new THREE.Color() };
    var capMat = capMaterial(), caps = cache.caps.map(function (c) {
      var geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(c.p, 3)); geo.setAttribute('normal', new THREE.BufferAttribute(c.nn, 3)); geo.setAttribute('aEdge', new THREE.BufferAttribute(c.d, 1));
      geo.setIndex(new THREE.BufferAttribute(c.i, 1)); geo.computeBoundingSphere();
      var m = new THREE.Mesh(geo, capMat); m.name = '_base'; m.visible = false; m.userData = { a: c.a, b: c.b }; figure.add(m); return m;
    });
    // see-through mode only: writes depth first so a ghost never shows its own inside
    var depthMat = new THREE.MeshBasicMaterial({ colorWrite: false }), veils = {};

    scene.add(figure);

    /* state */
    var theme = opts.theme === 'dark' ? 'dark' : 'light', levels = {}, heat = {}, selected = null, palette = null, quiet = opts.quiet === 'ghost' ? 'ghost' : 'solid';
    var parts = null, range = segmentsFor({}), fade = 1, fadeOld = null;
    var WHOLE = { cy: 0.9, half: 0.965, wide: 0.43, body: 0.93, near: 0.12, whole: true };
    var frame = WHOLE, cy = 0.9, dist0 = 0;               // frame = what the camera should fit; cy, dist0 = where it is now
    var yaw = -0.42, pitch = 0.05, zoom = 1, ty = 0, vyaw = 0, goal = null, W = 0, H = 0; // ty is relative to cy
    var still = !!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches), auto = !still && opts.spin !== false;
    var paused = false, dead = false, seen = true, raf = 0, last = 0, dirty = true;
    var ZMIN = 1, ZMAX = 3.2, PMIN = -0.35, PMAX = 0.6;

    function colors() {
      var C = {}, k, p = palette;
      for (k in COLORS[theme]) C[k] = COLORS[theme][k];
      if (p && (p.light || p.dark)) p = p[theme];
      if (p) {
        for (k in p) if (p[k]) C[k] = p[k];
        if (p.levels) C.levels = COLORS[theme].levels.map(function (c, i) { return p.levels[i] || c; });
        if (p.rim) C.cut = p.rim; if (p.ghost) C.dim = p.ghost;
      }
      return C;
    }
    var tmpC = new THREE.Color();
    function heatColor(C, v, out) { // 0 → level 0, 0+..1 → levels 1..4 continuously
      if (!(v > 0)) return out.set(C.levels[0]);
      var t = Math.min(1, v) * 3, i = Math.min(2, Math.floor(t)); return out.set(C.levels[1 + i]).lerp(tmpC.set(C.levels[2 + i]), t - i);
    }
    function amount(id) { return heat[id] != null ? heat[id] : levels[id] ? (levels[id] - 0.4) / 3.6 : 0; }
    function lit(id) { // does this muscle carry its colour in the current part view?
      if (!parts) return true;
      if (parts[id]) return true;
      if (!(amount(id) > 0)) return false;
      var r = REACH[id]; return r.length === 1 ? r[0] <= range.arm : r[0] >= range.a && r[1] <= range.b; // no coloured slivers at a cut
    }
    function paint() {
      var C = colors();
      list.forEach(function (m) {
        var b = m.name === '_base', mat = m.userData.mat, u = mat.userData.u, on = b ? !parts : lit(m.name);
        if (b || !on) mat.color.set(parts ? C.ghost : C.base);
        else if (heat[m.name] != null) heatColor(C, heat[m.name], mat.color); else mat.color.set(C.levels[levels[m.name] || 0]);
        u.uQuiet.value = !parts || on ? 0 : quiet === 'ghost' ? 2 : 1;
        var see = u.uQuiet.value === 2; if (mat.transparent !== see) { mat.transparent = see; mat.needsUpdate = true; }
        m.renderOrder = see ? 2 : 0;
        if (see && !veils[m.name]) { var v = veils[m.name] = new THREE.Mesh(m.userData.geo, depthMat); v.renderOrder = 1; figure.add(v); }
        if (veils[m.name]) veils[m.name].userData.on = see;
        u.uSel.value = m.name === selected ? 1 : 0; u.uDim.value = selected && m.name !== selected ? 0.5 : 0;
      });
      capMat.color.set(C.ghost).multiplyScalar(theme === 'dark' ? 0.8 : 0.9); shared.uCut.value.set(C.cut); shared.uRim.value.set(C.rim);
      shared.uSeam.value.set(C.line); shared.uOutline.value.set(C.select); shared.uDimC.value.set(C.dim);
      hemi.color.set(C.hemi[0]); hemi.groundColor.set(C.hemi[1]); hemi.intensity = C.hemi[2];
      key.intensity = C.key; fill.intensity = C.fill; rim.color.set(C.rim); rim2.color.set(C.rim); rim.intensity = C.rimI; rim2.intensity = C.rimI * 0.7;
      cut(); kick();
    }
    function cut() { // choose index ranges and caps for the visible segments
      var full = range.a === HEAD && range.b === SHANK && range.arm === FOREARM, r = range, old = fade < 1 ? fadeOld : null;
      var A = old ? Math.min(old.a, r.a) : r.a, Bz = old ? Math.max(old.b, r.b) : r.b, Ar = old ? Math.max(old.arm, r.arm) : r.arm;
      for (var i = 0; i < NSEG; i++) { var now = inSeg(r, i), was = old ? inSeg(old, i) : now; showArr[i] = now && was ? 1 : now ? fade : was ? 1 - fade : 0; }
      list.forEach(function (m) {
        var g = m.userData.seg, geo = m.userData.geo, any = 0;
        geo.clearGroups();
        if (full && !old) { m.material = m.userData.mat; any = 1; }
        else {
          var n1 = g[Bz + 1] - g[A], n2 = Ar < SHOULDER ? 0 : g[Ar + 1] - g[SHOULDER]; any = n1 + n2;
          if (n1) geo.addGroup(g[A], n1, 0); if (n2) geo.addGroup(g[SHOULDER], n2, 0);
          m.material = [m.userData.mat];
        }
        m.visible = any > 0;
        var v = veils[m.name]; if (v) { v.visible = m.visible && v.userData.on; v.material = full && !old ? depthMat : [depthMat]; }
      });
      caps.forEach(function (c) { c.visible = inSeg(r, c.userData.a) !== inSeg(r, c.userData.b); });
    }
    function eachPoint(fn) { // visible surface points (right half is enough, the figure is symmetric)
      list.forEach(function (m) {
        var d = m.userData.geo.attributes.aInfo.array, p = m.userData.geo.attributes.position.array;
        for (var i = 0, n = p.length / 6; i < n; i += 2) if (inSeg(range, d[i * 4 + 3])) fn(p[i * 3], p[i * 3 + 1], p[i * 3 + 2]);
      });
    }
    function measure() { // turn-proof frame: fits the part at every yaw
      if (range.a === HEAD && range.b === SHANK) return WHOLE;
      var y0 = 9, y1 = -9, tv = Math.tan(cam.fov * D2R / 2), pts = [], f;
      eachPoint(function (x, y, z) { if (y < y0) y0 = y; if (y > y1) y1 = y; pts.push(Math.sqrt(x * x + z * z), y); });
      f = { cy: (y0 + y1) / 2, body: (y1 - y0) / 2, pts: pts, dist: function (asp) {
        var th = tv * asp, k = Math.sqrt(1 / (th * th) + 1), d = 0;
        for (var i = 0; i < pts.length; i += 2) d = Math.max(d, pts[i] * k, (Math.abs(pts[i + 1] - f.cy) + pts[i] * 0.05) / tv + pts[i]);
        return d * 1.05;
      } };
      return f;
    }
    function fitDist() { var tan = Math.tan(cam.fov * D2R / 2); return frame.whole ? Math.max(0.965 / tan, 0.43 / (tan * cam.aspect)) : frame.dist(cam.aspect); }
    function halfH() { return frame.whole ? 0.965 : dist0 * Math.tan(cam.fov * D2R / 2); }
    function place() {
      var dist = dist0 / zoom + (frame.whole ? 0.12 : 0.05 * (1 - 1 / zoom));
      var half = halfH() / zoom, lim = Math.max(0, frame.body - half * 0.8);
      if (ty > lim) ty = lim; if (ty < -lim) ty = -lim;
      var y = cy + ty;
      cam.position.set(Math.sin(yaw) * Math.cos(pitch) * dist, y + Math.sin(pitch) * dist, Math.cos(yaw) * Math.cos(pitch) * dist);
      cam.lookAt(0, y, 0); rig.position.set(0, y, 0); rig.rotation.set(0, yaw, 0);
      cam.updateMatrixWorld();
    }
    function draw() { settle(); place(); renderer.render(scene, cam); dirty = false; }
    var mute = false;
    function kick() { if (mute) return; dirty = true; if (!raf && !paused && !dead && seen && !document.hidden) { raf = requestAnimationFrame(tick); } }
    function tick(now) {
      raf = 0; if (paused || dead) return;
      var dt = last ? Math.min(0.05, (now - last) / 1000) : 0.016, move = false;
      if (auto && !ptrs.size) { // slow idle turn, 30 fps is plenty
        if (last && now - last < 30) { raf = requestAnimationFrame(tick); return; }
        yaw += dt * 0.35; move = true;
      }
      last = now;
      if (fade < 1) { fade = Math.min(1, fade + dt / 0.38); if (fade === 1) fadeOld = null; cut(); move = true; }
      if (goal) {
        var k = still ? 1 : 1 - Math.exp(-dt * 9);
        yaw += (goal.yaw - yaw) * k; pitch += (goal.pitch - pitch) * k; zoom += (goal.zoom - zoom) * k; ty -= ty * k; cy += (frame.cy - cy) * k; dist0 += (fitDist() - dist0) * k;
        if (Math.abs(goal.yaw - yaw) < 0.002 && Math.abs(goal.zoom - zoom) < 0.002 && Math.abs(frame.cy - cy) + Math.abs(fitDist() - dist0) < 0.002) { cy = frame.cy; dist0 = fitDist(); ty = 0; yaw = goal.yaw; pitch = goal.pitch; zoom = goal.zoom; goal = null; dirty = true; }
        move = true;
      } else if (!ptrs.size && Math.abs(vyaw) > 0.02) { yaw += vyaw * dt; vyaw *= Math.exp(-dt * 3.2); move = true; }
      if (move || dirty) draw();
      if (move) raf = requestAnimationFrame(tick); else last = 0;
    }

    /* pointer control */
    var ptrs = new Map(), moved = 0, downAt = 0, lastT = 0, pinch = 0, pinY = 0, multi = false, ray = new THREE.Raycaster();
    function stopAuto() { auto = false; if (goal) { goal = null; cy = frame.cy; dist0 = fitDist(); } }
    function span() { var a = Array.from(ptrs.values()); return { d: Math.hypot(a[0].x - a[1].x, a[0].y - a[1].y), y: (a[0].y + a[1].y) / 2 }; }
    function perPx() { return 2 * halfH() / zoom / Math.max(1, H); }
    function zoomAt(z, cy) { // keep the height under the fingers in place
      z = Math.max(ZMIN, Math.min(ZMAX, z)); var r = el.getBoundingClientRect(), off = (r.top + r.height / 2 - cy) * 2 * halfH() / Math.max(1, H);
      ty += off / zoom - off / z; zoom = z;
    }
    function down(e) {
      if (e.pointerType === 'mouse' && e.button) return;
      stopAuto(); vyaw = 0; ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
      try { el.setPointerCapture(e.pointerId); } catch (x) { }
      if (ptrs.size === 1) { moved = 0; multi = false; downAt = lastT = e.timeStamp; }
      if (ptrs.size === 2) { multi = true; var s = span(); pinch = s.d; pinY = s.y; }
    }
    function moveP(e) {
      var p = ptrs.get(e.pointerId); if (!p) return;
      var dx = e.clientX - p.x, dy = e.clientY - p.y; p.x = e.clientX; p.y = e.clientY;
      if (ptrs.size === 2) {
        var s = span(); ty += (s.y - pinY) * perPx(); if (pinch > 0) zoomAt(zoom * s.d / pinch, s.y); pinch = s.d; pinY = s.y; kick(); return;
      }
      if (ptrs.size > 2 || multi) return;
      moved += Math.hypot(dx, dy); if (moved < 6) return;
      var a = -dx * 0.0095 / Math.sqrt(zoom), dt = Math.max(0.004, (e.timeStamp - lastT) / 1000); lastT = e.timeStamp;
      yaw += a; vyaw = vyaw * 0.6 + a / dt * 0.4; vyaw = Math.max(-9, Math.min(9, vyaw));
      pitch = Math.max(PMIN, Math.min(PMAX, pitch + dy * 0.005)); kick();
    }
    function up(e) {
      if (!ptrs.delete(e.pointerId)) return;
      if (e.type === 'pointercancel') { vyaw = 0; return; }
      if (ptrs.size || multi) { vyaw = 0; return; }
      if (moved < 6 && e.timeStamp - downAt < 600) { vyaw = 0; pick(e.clientX, e.clientY); }
      else if (still || e.timeStamp - lastT > 80) vyaw = 0;
      kick();
    }
    function hit(cx, cy) {
      var r = el.getBoundingClientRect(); place();
      ray.setFromCamera(new THREE.Vector2((cx - r.left) / r.width * 2 - 1, 1 - (cy - r.top) / r.height * 2), cam);
      var h = ray.intersectObjects(list.concat(caps).filter(function (m) { return m.visible; }), false)[0]; return h ? h.object.name : null;
    }
    function pick(cx, cy) { var id = hit(cx, cy); if (id === '_base') id = null; if (opts.onPick) opts.onPick(id); }
    function wheel(e) { var z = Math.max(ZMIN, Math.min(ZMAX, zoom * Math.exp(-e.deltaY * 0.0015))); if (Math.abs(z - zoom) < 1e-4) return; e.preventDefault(); stopAuto(); zoomAt(z, e.clientY); kick(); }
    function twoTouch(e) { if (e.touches.length > 1 && e.cancelable) e.preventDefault(); }
    function onVis() { if (!document.hidden) { last = 0; kick(); } }
    function lost(e) { e.preventDefault(); }
    var L = [['pointerdown', down], ['pointermove', moveP], ['pointerup', up], ['pointercancel', up], ['wheel', wheel, { passive: false }], ['touchstart', twoTouch, { passive: false }], ['touchmove', twoTouch, { passive: false }], ['webglcontextlost', lost], ['webglcontextrestored', kick]];
    L.forEach(function (l) { el.addEventListener(l[0], l[1], l[2]); });
    document.addEventListener('visibilitychange', onVis);

    function resize() {
      var w = container.clientWidth, h = container.clientHeight; if (!w || !h || (w === W && h === H)) return;
      W = w; H = h; renderer.setSize(w, h, false); pend = null; cam.aspect = w / h; cam.updateProjectionMatrix(); if (!goal) dist0 = fitDist(); dirty = true;
      if (!paused && !dead) draw(); // same frame, so the resized canvas never flashes empty
      kick();
    }
    var ro = window.ResizeObserver ? new ResizeObserver(resize) : null; if (ro) ro.observe(container);
    var io = window.IntersectionObserver ? new IntersectionObserver(function (e) { seen = e[e.length - 1].isIntersecting; last = 0; if (seen) kick(); else if (raf) { cancelAnimationFrame(raf); raf = 0; } }) : null; if (io) io.observe(el);

    /* choosing parts */
    function best() { // 0 = front, 1 = back
      var a = 0, b = 0, F = cache.face;
      IDS.forEach(function (id) { if (parts && !parts[id]) return; var v = amount(id) || (parts && parts[id] ? 0.01 : 0); a += v * F[id][0]; b += v * F[id][1]; });
      return b > a * 1.1 ? 1 : 0; // near ties go to the front
    }
    function turn(t) {
      auto = false; vyaw = 0; t += Math.round((yaw - t) / (2 * Math.PI)) * 2 * Math.PI; // shortest way round
      goal = { yaw: t, pitch: 0.05, zoom: 1 }; last = 0;
      if (still) { yaw = t; pitch = 0.05; zoom = 1; ty = 0; cy = frame.cy; dist0 = fitDist(); goal = null; }
      kick();
    }
    function usePalette(p) { palette = p || null; }
    function applyParts(p) { parts = p == null ? null : expand(p); range = segmentsFor(parts || {}); frame = measure(); }
    function setHeat(v) { heat = {}; if (v) IDS.forEach(function (id) { if (v[id] != null && isFinite(v[id])) heat[id] = Math.max(0, Math.min(1, +v[id])); }); }
    function setLevels(perWeek, lv) {
      perWeek = perWeek || {}; lv = lv || {}; levels = {};
      IDS.forEach(function (id) { var v = lv[id] != null ? lv[id] : levelOf(+perWeek[id] || 0); levels[id] = Math.max(0, Math.min(4, Math.round(v) || 0)); });
    }

    /* pictures: borrow the canvas, give it back before the browser paints */
    var pend = null, shots = new Map();
    function settle() { // back to the live size after pictures
      if (!pend) return; var p = pend; pend = null;
      renderer.setPixelRatio(p.pr); renderer.setSize(W || 1, H || 1, false); cam.clearViewOffset(); cam.aspect = W && H ? W / H : 1; cam.updateProjectionMatrix();
    }
    function snapshot(o) {
      o = o || {}; if (dead) return '';
      var w = Math.max(8, Math.round(o.width || 160)), h = Math.max(8, Math.round(o.height || 160)), sc = Math.min(4, o.scale || 2), memo;
      try { memo = JSON.stringify([o.parts, 'parts' in o, o.values, o.levels, o.view, w, h, sc, o.theme || theme, o.palette || palette]); } catch (e) { memo = null; }
      if (memo && shots.has(memo)) return shots.get(memo);
      var keep = { theme: theme, levels: levels, heat: heat, sel: selected, pal: palette, parts: parts, range: range, frame: frame, fade: fade, fo: fadeOld, yaw: yaw, pitch: pitch, zoom: zoom, ty: ty, cy: cy, d: dist0, raf: raf }, url = '';
      mute = true;
      try {
        if (o.theme) theme = o.theme === 'dark' ? 'dark' : 'light';
        if (o.palette) usePalette(o.palette);
        if (o.values || o.levels) { setLevels(null, o.levels); setHeat(o.values); }
        selected = null; fade = 1; fadeOld = null;
        applyParts('parts' in o ? o.parts : IDS.filter(function (id) { return amount(id) > 0; }));
        var v = o.view == null || o.view === 'best' ? (best() ? 'back34' : 'front34') : o.view;
        yaw = typeof v === 'number' ? v : v === 'front' ? 0 : v === 'back' ? Math.PI : v === 'back34' ? Math.PI + YAW34 : YAW34;
        pitch = 0.05; zoom = 1; ty = 0;
        if (!pend) pend = { pr: renderer.getPixelRatio() };
        if (el.width !== w * sc || el.height !== h * sc) { renderer.setPixelRatio(1); renderer.setSize(w * sc, h * sc, false); }
        cam.aspect = w / h; fitTight(); paint(); renderer.render(scene, cam); url = el.toDataURL('image/png');
      } catch (e) { if (typeof console !== 'undefined') console.warn('Body3D snapshot', e); }
      theme = keep.theme; levels = keep.levels; heat = keep.heat; selected = keep.sel; palette = keep.pal; parts = keep.parts; range = keep.range; frame = keep.frame; fade = keep.fade; fadeOld = keep.fo;
      yaw = keep.yaw; pitch = keep.pitch; zoom = keep.zoom; ty = keep.ty; cy = keep.cy; dist0 = keep.d;
      paint(); mute = false; // colours and ranges of the live view; its pixels follow below
      Promise.resolve().then(function () { if (pend && !dead) { if (W && H) draw(); else settle(); } });
      if (memo && url) { if (shots.size > 240) shots.delete(shots.keys().next().value); shots.set(memo, url); }
      return url;
    }
    function fitTight() { // exact fit of the visible part for one fixed angle
      var tv = Math.tan(cam.fov * D2R / 2), th = tv * cam.aspect, sy = Math.sin(yaw), cw = Math.cos(yaw), sp = Math.sin(pitch), cp = Math.cos(pitch), pts = [], i, d = 3, ox = 0, oy = 0;
      var up = frame.cy;
      eachPoint(function (x, y, z) { for (var s = -1; s < 2; s += 2) { var X = x * s, f = X * sy + z * cw, v = y - up; pts.push(X * cw - z * sy, v * cp - f * sp, f * cp + v * sp); } });
      for (var it = 0; it < 6; it++) {
        var a = 9, b = -9, c = 9, e = -9;
        for (i = 0; i < pts.length; i += 3) { var q = 1 / (d - pts[i + 2]), X = (pts[i] - ox) * q / th, Y = (pts[i + 1] - oy) * q / tv; if (X < a) a = X; if (X > b) b = X; if (Y < c) c = Y; if (Y > e) e = Y; }
        ox += (a + b) / 2 * d * th; oy += (c + e) / 2 * d * tv; d *= Math.max(b - a, e - c) / 2 / 0.95;
      }
      // camera frame: right, up, towards viewer
      var R = [cw, 0, -sy], U = [-sy * sp, cp, -cw * sp], N = [sy * cp, sp, cw * cp], T = [0, up, 0].map(function (t, k) { return t + R[k] * ox + U[k] * oy; });
      cam.position.set(T[0] + N[0] * d, T[1] + N[1] * d, T[2] + N[2] * d); cam.lookAt(T[0], T[1], T[2]); cam.updateProjectionMatrix(); cam.updateMatrixWorld();
      rig.position.set(0, up, 0); rig.rotation.set(0, yaw, 0);
    }

    if (opts.palette) usePalette(opts.palette);
    if (opts.parts !== undefined && opts.parts !== null) { applyParts(opts.parts); auto = false; if (best()) yaw = Math.PI + YAW34; }
    cy = frame.cy; paint(); resize();
    var me = {
      ok: true,
      setValues: function (perWeek, lv, intensity) { setLevels(perWeek, lv); setHeat(intensity); paint(); },
      setParts: function (p, o) {
        o = o || {}; var before = range, had = parts;
        applyParts(p);
        if (still || o.instant || paused || !W) { fade = 1; fadeOld = null; }
        else if (before.a !== range.a || before.b !== range.b || before.arm !== range.arm) { fadeOld = before; fade = 0; }
        paint();
        var v = o.view || (parts || had ? 'best' : 'keep');
        turn(v === 'front' ? 0 : v === 'back' ? Math.PI : v === 'keep' ? yaw : (parts && best() ? Math.PI : 0) + YAW34);
        if (o.instant && goal) { yaw = goal.yaw; pitch = goal.pitch; zoom = 1; ty = 0; cy = frame.cy; dist0 = fitDist(); goal = null; kick(); }
      },
      setPalette: function (p) { usePalette(p); paint(); },
      setTheme: function (t) { theme = t === 'dark' ? 'dark' : 'light'; paint(); },
      select: function (id) { selected = id && meshes[id] && id !== '_base' ? id : null; paint(); },
      view: function (v) { turn(v === 'back' ? Math.PI : 0); },
      bestView: function () { var b = best(); turn((b ? Math.PI : 0) + YAW34); return b ? 'back' : 'front'; },
      snapshot: snapshot,
      resize: resize,
      pause: function () { paused = true; if (raf) cancelAnimationFrame(raf); raf = 0; },
      resume: function () { if (dead) return; paused = false; last = 0; kick(); },
      dispose: function () {
        if (dead) return; dead = true; if (raf) cancelAnimationFrame(raf); if (ro) ro.disconnect(); if (io) io.disconnect();
        L.forEach(function (l) { el.removeEventListener(l[0], l[1], l[2]); }); document.removeEventListener('visibilitychange', onVis);
        live = live.filter(function (x) { return x !== me; }); list.concat(caps).forEach(function (m) { m.geometry.dispose(); }); list.forEach(function (m) { m.userData.mat.dispose(); }); capMat.dispose(); depthMat.dispose(); renderer.dispose(); renderer.forceContextLoss(); if (el.parentNode) el.parentNode.removeChild(el);
      },
      _test: { // used by test/ only
        triangles: cache.triangles, meshes: meshes, info: renderer.info, hit: hit,
        pose: function (y, p, z, t) { auto = false; goal = null; vyaw = 0; yaw = y; pitch = p || 0; zoom = z || 1; cy = frame.cy; dist0 = fitDist(); ty = t ? t - cy : 0; fade = 1; fadeOld = null; cut(); draw(); },
        state: function () { return { yaw: yaw, pitch: pitch, zoom: zoom, ty: cy + ty, parts: parts, range: range, running: !!raf, auto: auto }; }
      }
    };
    live.push(me);
    return me;
  }
  var live = [], hidden = null;
  function sharedSnapshot(o) { // uses a running viewer if there is one, else one hidden helper
    var v = live[0] || hidden;
    if (!v) {
      if (typeof document === 'undefined') return '';
      var d = document.createElement('div'); v = hidden = create(d, { spin: false }); if (!v.ok) return '';
      v.pause(); live = live.filter(function (x) { return x !== v; });
    }
    return v.snapshot(o);
  }

  var api = { create: create, IDS: IDS.slice(), GROUPS: GROUPS, LEVELS: { light: COLORS.light.levels.slice(), dark: COLORS.dark.levels.slice() }, snapshot: sharedSnapshot };
  if (typeof window !== 'undefined') window.Body3D = api;
  if (typeof module !== 'undefined') { api._build = buildMeshData; module.exports = api; }
})();
