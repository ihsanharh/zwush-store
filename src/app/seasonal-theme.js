/**
 * Server-driven adaptive seasonal theme & living voxel atmosphere engine
 * for zwush.store. Supports: default, christmas (Natal), summer, halloween.
 * - Uses sculpted, asymmetric, non-repetitive seasonal voxel props (zero stamped tile seams).
 * - Automatically scales canvas buffer & FPS across 3 tiers (high / mid / low)
 *   with a live FPS watchdog so 1GB RAM / older mobile devices remain smooth.
 */
export const ZWUSH_EVENT_THEMES = {
  default: {
    sym: "",
    particleKind: "voxel",
    sparkColors: ["#FECD35", "#34D399", "#38BDF8", "#FFFFFF"],
    sendingIcon:
      '<svg viewBox="0 0 48 48" class="w-11 h-11 zwush-mini-bob" fill="none">' +
      '<rect x="8" y="18" width="32" height="24" rx="3" fill="#2D8CFF" stroke="#0F172A" stroke-width="2.5"/>' +
      '<rect x="6" y="13" width="36" height="7" rx="2" fill="#60A5FA" stroke="#0F172A" stroke-width="2.5"/>' +
      '<rect x="21" y="13" width="6" height="29" fill="#FECD35"/>' +
      '<rect x="14" y="7" width="9" height="6" rx="1.5" fill="#FECD35" stroke="#0F172A" stroke-width="2"/>' +
      '<rect x="25" y="7" width="9" height="6" rx="1.5" fill="#FECD35" stroke="#0F172A" stroke-width="2"/>' +
      "</svg>",
    cubeeProp: "",
    skyProps: "",
    islandProps: "",
    navInner: "",
    heroOuterTop: "",
    topDecor: "",
    saleOuterTop: "",
    saleInner: "",
  },
  christmas: {
    sym: "❄",
    particleKind: "christmas",
    sparkColors: ["#BAE6FD", "#38BDF8", "#FDE047", "#F87171", "#FFFFFF"],
    sendingIcon:
      '<svg viewBox="0 0 48 48" class="w-11 h-11 zwush-mini-bob" fill="none">' +
      '<rect x="8" y="18" width="32" height="24" rx="3" fill="#DC2626" stroke="#0F172A" stroke-width="2.5"/>' +
      '<rect x="6" y="13" width="36" height="7" rx="2" fill="#EF4444" stroke="#0F172A" stroke-width="2.5"/>' +
      '<rect x="21" y="13" width="6" height="29" fill="#FECD35"/>' +
      '<rect x="14" y="7" width="9" height="6" rx="1.5" fill="#FECD35" stroke="#0F172A" stroke-width="2"/>' +
      '<rect x="25" y="7" width="9" height="6" rx="1.5" fill="#FECD35" stroke="#0F172A" stroke-width="2"/>' +
      '<rect x="8" y="11" width="12" height="3.5" rx="1" fill="#F8FAFC"/>' +
      "</svg>",
    cubeeProp:
      '<polygon points="274,82 308,52 338,82" fill="#DC2626" stroke="#0F172A" stroke-width="3"/><rect x="270" y="78" width="72" height="9" rx="4" fill="#FFFFFF" stroke="#0F172A" stroke-width="2.5"/><circle cx="308" cy="50" r="6" fill="#FFFFFF" stroke="#0F172A" stroke-width="2.5"/><rect x="276" y="132" width="62" height="7" rx="2" fill="#DC2626" stroke="#0F172A" stroke-width="2"/><rect x="288" y="132" width="12" height="13" rx="2" fill="#FFFFFF" stroke="#0F172A" stroke-width="2"/>',
    skyProps:
      '<rect x="196" y="22" width="6" height="6" fill="#E0F2FE" opacity="0.75"/><rect x="242" y="42" width="4" height="4" fill="#BAE6FD" opacity="0.7"/><rect x="112" y="34" width="5" height="5" fill="#FFFFFF" opacity="0.65"/>',
    islandProps:
      '<rect x="156" y="99" width="98" height="6" rx="2" fill="#F8FAFC" stroke="#0F172A" stroke-width="2"/><rect x="142" y="156" width="14" height="20" fill="#78350F" stroke="#0F172A" stroke-width="2.5"/><polygon points="124,160 149,130 174,160" fill="#15803D" stroke="#0F172A" stroke-width="2.5"/><polygon points="129,142 149,116 169,142" fill="#16A34A" stroke="#0F172A" stroke-width="2.5"/><rect x="145" y="108" width="8" height="8" fill="#FECD35" stroke="#0F172A" stroke-width="2"/><rect x="139" y="148" width="5" height="5" fill="#EF4444"/><rect x="155" y="136" width="5" height="5" fill="#38BDF8"/><rect x="152" y="150" width="5" height="5" fill="#FECD35"/>',
    navInner:
      // Asymmetric frosted corner snow tufts + tiny pine sprig on right (zero repeating tiles)
      '<svg class="pointer-events-none absolute top-0 left-0 w-28 h-7 opacity-95" viewBox="0 0 112 28" fill="none">' +
      '<path d="M0,0 H96 V5 H74 V9 H52 V6 H32 V12 H16 V8 H0 Z" fill="#F8FAFC"/>' +
      '<path d="M16,8 H32 V14 H16 Z M52,6 H74 V11 H52 Z" fill="#BAE6FD" opacity="0.7"/>' +
      '<rect x="22" y="14" width="4" height="4" fill="#7DD3FC" opacity="0.75"/>' +
      "</svg>" +
      '<svg class="pointer-events-none absolute top-0 right-0 w-36 h-8 opacity-95" viewBox="0 0 144 32" fill="none">' +
      '<path d="M144,0 H34 V4 H58 V8 H84 V5 H108 V12 H126 V9 H144 Z" fill="#F8FAFC"/>' +
      '<path d="M108,12 H126 V15 H108 Z M58,8 H84 V10 H58 Z" fill="#BAE6FD" opacity="0.7"/>' +
      '<rect x="128" y="4" width="10" height="5" fill="#15803D"/><rect x="120" y="6" width="9" height="5" fill="#22C55E"/>' +
      '<rect x="126" y="7" width="4" height="4" fill="#EF4444"/>' +
      "</svg>",
    heroOuterTop:
      // Sculpted organic left & right corner snowdrifts with pine sprigs & holly berries (zero tiling!)
      '<svg class="zwush-snow-corner pointer-events-none absolute -top-1.5 left-2 sm:left-4 w-44 sm:w-64 h-8" viewBox="0 0 256 32" fill="none">' +
      '<path d="M4,6 H232 V11 H196 V15 H156 V11 H124 V17 H86 V12 H54 V19 H26 V13 H4 Z" fill="#F8FAFC"/>' +
      '<path d="M26,13 H54 V21 H26 Z M86,12 H124 V19 H86 Z M156,11 H196 V16 H156 Z" fill="#BAE6FD"/>' +
      '<rect x="34" y="21" width="5" height="6" fill="#7DD3FC" opacity="0.85"/>' +
      '<rect x="98" y="19" width="4" height="5" fill="#7DD3FC" opacity="0.8"/>' +
      '<rect x="174" y="16" width="4" height="4" fill="#7DD3FC" opacity="0.7"/>' +
      '<rect x="10" y="2" width="16" height="7" fill="#15803D"/><rect x="20" y="5" width="14" height="6" fill="#22C55E"/>' +
      '<rect x="18" y="6" width="5" height="5" fill="#EF4444"/><rect x="24" y="8" width="4" height="4" fill="#DC2626"/>' +
      "</svg>" +
      '<svg class="zwush-snow-corner pointer-events-none absolute -top-1.5 right-2 sm:right-4 w-40 sm:w-56 h-8" viewBox="0 0 224 32" fill="none">' +
      '<path d="M220,6 H18 V10 H52 V14 H88 V10 H126 V18 H162 V13 H192 V16 H220 Z" fill="#F8FAFC"/>' +
      '<path d="M126,10 H162 V20 H126 Z M52,10 H88 V15 H52 Z" fill="#BAE6FD"/>' +
      '<rect x="142" y="20" width="5" height="7" fill="#7DD3FC" opacity="0.85"/>' +
      '<rect x="66" y="15" width="4" height="4" fill="#7DD3FC" opacity="0.75"/>' +
      '<rect x="194" y="2" width="18" height="7" fill="#15803D"/><rect x="184" y="5" width="14" height="6" fill="#22C55E"/>' +
      '<rect x="196" y="6" width="5" height="5" fill="#EF4444"/>' +
      "</svg>",
    topDecor:
      // Living aurora veil + warm glowing fairy lights + sculpted non-repeating snowbank contour at base
      '<div class="zwush-aurora-veil"></div>' +
      '<svg class="pointer-events-none absolute top-0 left-0 right-0 w-full h-14 sm:h-16" viewBox="0 0 1000 64" preserveAspectRatio="none" fill="none">' +
      '<path d="M0,12 Q115,44 235,14 Q365,48 505,13 Q645,46 775,15 Q895,42 1000,11" stroke="var(--zw-garland-wire, #1E293B)" stroke-width="2.4"/>' +
      '<g class="zwush-twinkle-a">' +
      '<circle cx="72" cy="28" r="4.8" fill="#FDE047"/><circle cx="72" cy="28" r="12" fill="#FDE047" opacity="0.24"/>' +
      '<circle cx="318" cy="30" r="4.8" fill="#38BDF8"/><circle cx="318" cy="30" r="12" fill="#38BDF8" opacity="0.26"/>' +
      '<circle cx="578" cy="29" r="4.8" fill="#F87171"/><circle cx="578" cy="29" r="12" fill="#F87171" opacity="0.25"/>' +
      '<circle cx="835" cy="27" r="4.8" fill="#4ADE80"/><circle cx="835" cy="27" r="12" fill="#4ADE80" opacity="0.24"/>' +
      "</g>" +
      '<g class="zwush-twinkle-b">' +
      '<circle cx="192" cy="23" r="4.6" fill="#F87171"/><circle cx="192" cy="23" r="11" fill="#F87171" opacity="0.24"/>' +
      '<circle cx="448" cy="26" r="4.6" fill="#FDE047"/><circle cx="448" cy="26" r="11" fill="#FDE047" opacity="0.24"/>' +
      '<circle cx="712" cy="26" r="4.6" fill="#38BDF8"/><circle cx="712" cy="26" r="11" fill="#38BDF8" opacity="0.25"/>' +
      '<circle cx="942" cy="24" r="4.6" fill="#FDE047"/><circle cx="942" cy="24" r="11" fill="#FDE047" opacity="0.24"/>' +
      "</g></svg>" +
      // Organic wide sculpted snowdrift horizon along hero floor (single wide asymmetric shape, zero seams)
      '<svg class="pointer-events-none absolute bottom-0 left-0 right-0 w-full h-8 opacity-90" viewBox="0 0 1200 32" preserveAspectRatio="none" fill="none">' +
      '<path d="M0,32 V18 H84 V14 H176 V20 H310 V15 H420 V22 H590 V17 H710 V12 H845 V19 H980 V13 H1095 V17 H1200 V32 Z" fill="#BAE6FD" opacity="0.24"/>' +
      '<path d="M0,32 V23 H130 V19 H260 V25 H465 V21 H640 V26 H790 V18 H935 V24 H1080 V20 H1200 V32 Z" fill="#F8FAFC" opacity="0.32"/>' +
      "</svg>" +
      // Gently pulsing frosted pixel crystal snowflakes in opposite corners
      '<svg class="zwush-twinkle-a pointer-events-none absolute bottom-5 right-6 w-14 h-14 opacity-30" viewBox="0 0 48 48" fill="none">' +
      '<rect x="22" y="4" width="4" height="40" fill="#BAE6FD"/><rect x="4" y="22" width="40" height="4" fill="#BAE6FD"/>' +
      '<rect x="11" y="11" width="5" height="5" fill="#E0F2FE"/><rect x="32" y="32" width="5" height="5" fill="#E0F2FE"/>' +
      '<rect x="32" y="11" width="5" height="5" fill="#E0F2FE"/><rect x="11" y="32" width="5" height="5" fill="#E0F2FE"/>' +
      "</svg>" +
      '<svg class="zwush-twinkle-b pointer-events-none absolute bottom-10 left-6 w-8 h-8 opacity-25" viewBox="0 0 48 48" fill="none">' +
      '<rect x="22" y="4" width="4" height="40" fill="#E0F2FE"/><rect x="4" y="22" width="40" height="4" fill="#E0F2FE"/>' +
      "</svg>",
    saleOuterTop:
      // Organic corner snow mounds on showcase (left + right only, never a repetitive bar across the top!)
      '<svg class="zwush-snow-corner pointer-events-none absolute -top-1.5 left-3 w-32 sm:w-44 h-6" viewBox="0 0 176 24" fill="none">' +
      '<path d="M2,5 H160 V9 H126 V13 H92 V9 H58 V15 H28 V10 H2 Z" fill="#F8FAFC"/>' +
      '<path d="M28,10 H58 V17 H28 Z M92,9 H126 V14 H92 Z" fill="#BAE6FD"/>' +
      '<rect x="38" y="17" width="4" height="5" fill="#7DD3FC" opacity="0.8"/>' +
      '<rect x="8" y="2" width="12" height="5" fill="#15803D"/><rect x="14" y="4" width="4" height="4" fill="#EF4444"/>' +
      "</svg>" +
      '<svg class="zwush-snow-corner pointer-events-none absolute -top-1.5 right-3 w-28 sm:w-36 h-6" viewBox="0 0 144 24" fill="none">' +
      '<path d="M142,5 H16 V9 H48 V13 H84 V10 H116 V15 H142 Z" fill="#F8FAFC"/>' +
      '<path d="M84,10 H116 V16 H84 Z" fill="#BAE6FD"/>' +
      '<rect x="98" y="16" width="4" height="4" fill="#7DD3FC" opacity="0.75"/>' +
      "</svg>",
    saleInner:
      '<svg class="zwush-twinkle-b pointer-events-none absolute top-2 right-3 w-11 h-11 opacity-20" viewBox="0 0 48 48" fill="none">' +
      '<rect x="22" y="4" width="4" height="40" fill="#BAE6FD"/><rect x="4" y="22" width="40" height="4" fill="#BAE6FD"/>' +
      '<rect x="12" y="12" width="4" height="4" fill="#E0F2FE"/><rect x="32" y="32" width="4" height="4" fill="#E0F2FE"/>' +
      "</svg>",
  },
  summer: {
    sym: "☀",
    particleKind: "summer",
    sparkColors: ["#FDE047", "#F59E0B", "#22D3EE", "#FB7185", "#4ADE80"],
    sendingIcon:
      '<svg viewBox="0 0 48 48" class="w-11 h-11 zwush-mini-bob" fill="none">' +
      '<rect x="8" y="18" width="32" height="24" rx="3" fill="#06B6D4" stroke="#0F172A" stroke-width="2.5"/>' +
      '<rect x="6" y="13" width="36" height="7" rx="2" fill="#22D3EE" stroke="#0F172A" stroke-width="2.5"/>' +
      '<rect x="21" y="13" width="6" height="29" fill="#FDE047"/>' +
      '<rect x="14" y="7" width="9" height="6" rx="1.5" fill="#FB923C" stroke="#0F172A" stroke-width="2"/>' +
      '<rect x="25" y="7" width="9" height="6" rx="1.5" fill="#FB923C" stroke="#0F172A" stroke-width="2"/>' +
      "</svg>",
    cubeeProp:
      '<rect x="277" y="99" width="15" height="10" rx="1" fill="#0F172A"/><rect x="295" y="99" width="15" height="10" rx="1" fill="#0F172A"/><rect x="292" y="102" width="3" height="3" fill="#0F172A"/><rect x="279" y="101" width="6" height="3" fill="#38BDF8"/><rect x="297" y="101" width="6" height="3" fill="#38BDF8"/>',
    skyProps:
      '<rect x="352" y="14" width="38" height="38" rx="4" fill="#FECD35" stroke="#F59E0B" stroke-width="3"/><rect x="358" y="20" width="26" height="26" rx="2" fill="#FEF08A"/><rect x="368" y="2" width="6" height="8" fill="#FDE047"/><rect x="368" y="56" width="6" height="8" fill="#FDE047"/><rect x="340" y="30" width="8" height="6" fill="#FDE047"/><rect x="394" y="30" width="8" height="6" fill="#FDE047"/>',
    islandProps:
      '<rect x="142" y="122" width="12" height="54" fill="#92400E" stroke="#0F172A" stroke-width="2.5"/><rect x="144" y="132" width="8" height="3" fill="#78350F"/><rect x="144" y="148" width="8" height="3" fill="#78350F"/><rect x="116" y="112" width="34" height="12" rx="2" fill="#16A34A" stroke="#0F172A" stroke-width="2.5"/><rect x="146" y="110" width="34" height="12" rx="2" fill="#22C55E" stroke="#0F172A" stroke-width="2.5"/><rect x="128" y="102" width="36" height="10" rx="2" fill="#4ADE80" stroke="#0F172A" stroke-width="2.5"/><rect x="256" y="158" width="22" height="18" rx="3" fill="#06B6D4" stroke="#0F172A" stroke-width="2.5"/><rect x="258" y="158" width="18" height="6" fill="#F97316"/>',
    navInner:
      '<svg class="pointer-events-none absolute right-0 top-0 h-full w-36 opacity-35" viewBox="0 0 144 56" fill="none">' +
      '<rect x="96" y="0" width="48" height="12" fill="#16A34A"/><rect x="110" y="12" width="34" height="10" fill="#22C55E"/>' +
      '<rect x="82" y="8" width="26" height="8" fill="#4ADE80"/>' +
      '<rect x="120" y="16" width="8" height="8" rx="2" fill="#FB7185"/><rect x="122" y="18" width="4" height="4" fill="#FDE047"/>' +
      "</svg>",
    heroOuterTop: "",
    topDecor:
      // Breathing warm volumetric sunbeams + gently swaying voxel palm canopies + animated gliding ocean waves
      '<svg class="zwush-sun-pulse pointer-events-none absolute top-0 right-0 w-72 h-64 opacity-40" viewBox="0 0 288 256" fill="none">' +
      '<polygon points="288,0 200,0 70,256 150,256" fill="url(#zwushSunRay)"/>' +
      '<polygon points="288,0 288,75 180,256 245,256" fill="url(#zwushSunRay)"/>' +
      '<defs><linearGradient id="zwushSunRay" x1="288" y1="0" x2="120" y2="256" gradientUnits="userSpaceOnUse">' +
      '<stop stop-color="#FEF08A" stop-opacity="0.8"/><stop offset="1" stop-color="#FEF08A" stop-opacity="0"/>' +
      "</linearGradient></defs></svg>" +
      '<svg class="zwush-palm-left pointer-events-none absolute top-0 left-0 w-28 sm:w-40 h-24 sm:h-32" viewBox="0 0 160 128" fill="none">' +
      '<path d="M0,0 H88 V16 H60 V30 H32 V48 H14 V72 H0 Z" fill="#15803D"/>' +
      '<path d="M0,0 H70 V12 H44 V26 H20 V42 H0 Z" fill="#22C55E"/>' +
      '<path d="M0,0 H40 V10 H18 V24 H0 Z" fill="#4ADE80"/>' +
      '<rect x="60" y="16" width="18" height="8" fill="#16A34A"/>' +
      '<rect x="32" y="30" width="20" height="8" fill="#16A34A"/>' +
      '<rect x="18" y="34" width="10" height="10" rx="2" fill="#FB7185"/><rect x="21" y="37" width="4" height="4" fill="#FDE047"/>' +
      "</svg>" +
      '<svg class="zwush-palm-right pointer-events-none absolute top-0 right-0 w-28 sm:w-40 h-24 sm:h-32" viewBox="0 0 160 128" fill="none">' +
      '<path d="M160,0 H72 V16 H100 V30 H128 V48 H146 V72 H160 Z" fill="#15803D"/>' +
      '<path d="M160,0 H90 V12 H116 V26 H140 V42 H160 Z" fill="#22C55E"/>' +
      '<path d="M160,0 H120 V10 H142 V24 H160 Z" fill="#4ADE80"/>' +
      '<rect x="100" y="24" width="20" height="20" rx="3" fill="#FDE047" opacity="0.92"/>' +
      "</svg>" +
      // Dual-layer gently gliding ocean waves at hero floor (wide asymmetric wave pattern, smooth drift!)
      '<div class="zwush-wave-layer zwush-wave-back"></div>' +
      '<div class="zwush-wave-layer zwush-wave-front"></div>',
    saleOuterTop: "",
    saleInner:
      // Lush tropical corner frond + hibiscus pixel blossom (organic, asymmetric, not stamped triangles)
      '<svg class="pointer-events-none absolute top-0 right-0 w-32 h-24 opacity-40" viewBox="0 0 128 96" fill="none">' +
      '<path d="M128,0 H56 V14 H82 V26 H106 V42 H120 V56 H128 Z" fill="#15803D"/>' +
      '<path d="M128,0 H74 V10 H96 V22 H116 V34 H128 Z" fill="#22C55E"/>' +
      '<rect x="104" y="18" width="10" height="10" rx="2" fill="#FB7185"/><rect x="107" y="21" width="4" height="4" fill="#FDE047"/>' +
      "</svg>" +
      '<div class="zwush-wave-layer zwush-wave-front opacity-60"></div>',
  },
  halloween: {
    sym: "🎃",
    particleKind: "halloween",
    sparkColors: ["#F97316", "#A855F7", "#FEF08A", "#C084FC", "#FB923C"],
    sendingIcon:
      '<svg viewBox="0 0 48 48" class="w-11 h-11 zwush-mini-bob" fill="none">' +
      '<rect x="8" y="15" width="32" height="26" rx="4" fill="#EA580C" stroke="#0F172A" stroke-width="2.5"/>' +
      '<rect x="21" y="8" width="6" height="8" rx="1.5" fill="#15803D" stroke="#0F172A" stroke-width="2"/>' +
      '<g class="zwush-mini-flicker">' +
      '<rect x="14" y="23" width="6" height="5" fill="#FEF08A"/>' +
      '<rect x="28" y="23" width="6" height="5" fill="#FEF08A"/>' +
      '<rect x="15" y="32" width="18" height="4" fill="#FEF08A"/>' +
      "</g></svg>",
    cubeeProp:
      '<polygon points="274,82 308,44 338,82" fill="#581C87" stroke="#0F172A" stroke-width="3"/><rect x="266" y="76" width="82" height="9" rx="3" fill="#7E22CE" stroke="#0F172A" stroke-width="2.5"/><rect x="284" y="70" width="44" height="6" fill="#F97316"/><rect x="302" y="69" width="8" height="8" fill="#FECD35" stroke="#0F172A" stroke-width="1.5"/>',
    skyProps:
      '<rect x="346" y="16" width="42" height="42" rx="6" fill="#FEF3C7" stroke="#F59E0B" stroke-width="3"/><rect x="356" y="24" width="10" height="10" fill="#FDE68A"/><rect x="372" y="38" width="8" height="8" fill="#FDE68A"/><path d="M188 32 h6 v-4 h4 v4 h6 v4 h-4 v4 h-4 v-4 h-4 v4 h-4 v-4 h-4 v-4 h4 z" fill="#0F172A" opacity="0.85"/><path d="M236 52 h5 v-3 h3 v3 h5 v3 h-3 v3 h-3 v-3 h-3 v3 h-3 v-3 h-3 v-3 h2 z" fill="#0F172A" opacity="0.75"/>',
    islandProps:
      '<rect x="252" y="144" width="34" height="32" rx="4" fill="#F97316" stroke="#0F172A" stroke-width="3"/><rect x="265" y="136" width="8" height="10" fill="#15803D" stroke="#0F172A" stroke-width="2.5"/><rect x="258" y="153" width="7" height="6" fill="#FEF08A"/><rect x="273" y="153" width="7" height="6" fill="#FEF08A"/><rect x="260" y="164" width="18" height="5" fill="#FEF08A"/><rect x="264" y="164" width="3" height="2" fill="#F97316"/><rect x="271" y="164" width="3" height="2" fill="#F97316"/><rect x="138" y="158" width="18" height="18" rx="3" fill="#EA580C" stroke="#0F172A" stroke-width="2.5"/><rect x="142" y="164" width="4" height="4" fill="#FEF08A"/><rect x="149" y="164" width="4" height="4" fill="#FEF08A"/>',
    navInner:
      '<svg class="zwush-cobweb-art pointer-events-none absolute top-0 left-0 w-16 h-14 opacity-35" viewBox="0 0 64 56" fill="none">' +
      '<path d="M0,0 L64,0 M0,0 L0,56 M0,0 L48,48 M0,0 L56,22 M0,0 L22,52" stroke="currentColor" stroke-width="1.5"/>' +
      '<path d="M18,0 Q16,16 0,18 M36,0 Q32,32 0,36" stroke="currentColor" stroke-width="1.3" fill="none"/>' +
      "</svg>",
    heroOuterTop: "",
    topDecor:
      // Eerie drifting mist + glowing harvest moon + gliding bats + asymmetric cobwebs + swinging spider + sculpted non-repeating haunted horizon
      '<div class="zwush-spooky-mist"></div>' +
      '<svg class="pointer-events-none absolute top-3 right-6 sm:right-10 w-28 sm:w-36 h-28 sm:h-36 opacity-80" viewBox="0 0 144 144" fill="none">' +
      '<circle class="zwush-sun-pulse" cx="94" cy="48" r="44" fill="#F97316" opacity="0.20"/>' +
      '<rect x="70" y="24" width="48" height="48" rx="6" fill="#FDBA74" opacity="0.9"/>' +
      '<rect x="78" y="34" width="10" height="8" fill="#FB923C" opacity="0.5"/>' +
      '<rect x="98" y="50" width="12" height="10" fill="#FB923C" opacity="0.45"/>' +
      '<g class="zwush-bat-glide"><path d="M14,46 h6 v4 h4 v-4 h6 v8 h-4 v4 h-8 v-4 h-4 Z" fill="#18181B"/></g>' +
      '<g class="zwush-bat-glide-b"><path d="M44,24 h4 v3 h4 v-3 h4 v6 h-3 v3 h-6 v-3 h-3 Z" fill="#18181B"/></g>' +
      "</svg>" +
      '<svg class="zwush-cobweb-art pointer-events-none absolute top-0 left-0 w-24 sm:w-32 h-24 sm:h-32 opacity-45" viewBox="0 0 128 128" fill="none">' +
      '<path d="M0,0 L128,0 M0,0 L0,128 M0,0 L96,96 M0,0 L118,46 M0,0 L46,118" stroke="currentColor" stroke-width="1.8"/>' +
      '<path d="M26,0 Q24,24 0,26 M54,0 Q48,48 0,54 M84,0 Q72,72 0,84 M114,0 Q96,96 0,114" stroke="currentColor" stroke-width="1.5" fill="none"/>' +
      "</svg>" +
      '<svg class="zwush-cobweb-art pointer-events-none absolute top-0 right-0 w-20 sm:w-28 h-20 sm:h-28 opacity-40" viewBox="0 0 112 112" fill="none">' +
      '<path d="M112,0 L0,0 M112,0 L112,112 M112,0 L28,84 M112,0 L12,42 M112,0 L70,100" stroke="currentColor" stroke-width="1.6"/>' +
      '<path d="M88,0 Q90,22 112,24 M62,0 Q68,44 112,50 M34,0 Q46,66 112,78" stroke="currentColor" stroke-width="1.4" fill="none"/>' +
      "</svg>" +
      '<svg class="zwush-spider-swing hidden sm:block pointer-events-none absolute top-0 left-24 w-7 h-16" viewBox="0 0 28 64" fill="none">' +
      '<rect x="13" y="0" width="2" height="34" fill="#CBD5E1" opacity="0.7"/>' +
      '<rect x="8" y="34" width="12" height="10" fill="#18181B"/>' +
      '<g class="zwush-candle-flicker"><rect x="10" y="38" width="3" height="3" fill="#F97316"/><rect x="15" y="38" width="3" height="3" fill="#F97316"/></g>' +
      '<rect x="4" y="35" width="4" height="2" fill="#18181B"/><rect x="20" y="35" width="4" height="2" fill="#18181B"/>' +
      '<rect x="4" y="40" width="4" height="2" fill="#18181B"/><rect x="20" y="40" width="4" height="2" fill="#18181B"/>' +
      "</svg>" +
      // Sculpted wide haunted skyline (uneven crooked fence + dead tree + peeking flickering eyes, zero repetitive spikes!)
      '<svg class="zwush-haunted-horizon pointer-events-none absolute bottom-0 left-0 right-0 w-full h-12" viewBox="0 0 1200 48" preserveAspectRatio="none" fill="none">' +
      '<path d="M0,48 V36 H54 V24 L60,16 L66,24 V36 H132 V28 H150 V36 H240 V32 H340 V22 L348,12 L356,22 V34 H460 V38 H610 V29 H642 V18 H652 V8 H660 V18 H672 V24 H660 V34 H760 V38 H895 V24 L902,16 L909,24 V36 H990 V26 L996,18 L1002,26 V36 H1120 V30 H1200 V48 Z" fill="#090512" opacity="0.46"/>' +
      '<g class="zwush-candle-flicker">' +
      '<rect x="136" y="32" width="4" height="3" fill="#FEF08A"/><rect x="143" y="32" width="4" height="3" fill="#FEF08A"/>' +
      '<rect x="1136" y="34" width="4" height="3" fill="#F97316"/><rect x="1144" y="34" width="4" height="3" fill="#F97316"/>' +
      "</g></svg>",
    saleOuterTop: "",
    saleInner:
      '<svg class="zwush-cobweb-art pointer-events-none absolute top-0 right-0 w-24 h-24 opacity-35" viewBox="0 0 96 96" fill="none">' +
      '<path d="M96,0 L0,0 M96,0 L96,96 M96,0 L24,72 M96,0 L10,36" stroke="currentColor" stroke-width="1.6"/>' +
      '<path d="M72,0 Q74,22 96,24 M46,0 Q52,44 96,50" stroke="currentColor" stroke-width="1.4" fill="none"/>' +
      "</svg>" +
      '<svg class="pointer-events-none absolute bottom-2 right-3 w-11 h-11 opacity-55" viewBox="0 0 40 40" fill="none">' +
      '<rect x="6" y="10" width="28" height="24" rx="3" fill="#EA580C"/>' +
      '<rect x="17" y="4" width="6" height="6" fill="#15803D"/>' +
      '<g class="zwush-candle-flicker">' +
      '<rect x="11" y="17" width="6" height="5" fill="#FEF08A"/><rect x="23" y="17" width="6" height="5" fill="#FEF08A"/>' +
      '<rect x="12" y="26" width="16" height="4" fill="#FEF08A"/>' +
      "</g></svg>",
  },
};

const TIER_SPECS = {
  high: { scale: 1, fps: 36, richCount: 34, otherCount: 18 },
  mid: { scale: 0.75, fps: 24, richCount: 20, otherCount: 12 },
  low: { scale: 0.4, fps: 15, richCount: 8, otherCount: 5 },
};

function detectInitialPerfTier() {
  try {
    const mem = Number(navigator.deviceMemory) || 0;
    const cores = Number(navigator.hardwareConcurrency) || 0;
    const saveData = Boolean(navigator.connection && navigator.connection.saveData);
    const isTouch = typeof window.matchMedia === "function" && window.matchMedia("(hover: none)").matches;
    const isSmall = window.innerWidth <= 767;
    if (saveData || (mem > 0 && mem <= 2) || (cores > 0 && cores <= 2)) return "low";
    if ((mem > 0 && mem <= 4) || (cores > 0 && cores <= 4) || (isTouch && isSmall)) return "mid";
    return "high";
  } catch {
    return "mid";
  }
}

export function createSeasonalThemeEngine() {
  let perfTier = detectInitialPerfTier();
  let currentEvent = "default";
  let fxEnabled = true;
  let autoDisabledByJank = false;
  let particles = [];
  let rafId = null;
  let lastDrawTs = 0;
  let slowFrameStreak = 0;
  let scrollPaused = false;
  let scrollResumeTimer = null;
  let resizeTimer = null;
  let initialized = false;
  let canvasStarted = false;
  let canvasDeferScheduled = false;
  let lastParticleKind = "voxel";

  function applyPerfAttr() {
    document.documentElement.dataset.perf = perfTier;
    const canvas = document.getElementById("zwushSeasonalCanvas");
    if (canvas) canvas.classList.toggle("is-pixelated", perfTier !== "high");
  }

  function getCanvasCtx() {
    const canvas = document.getElementById("zwushSeasonalCanvas");
    if (!canvas) return null;
    const ctx = canvas.getContext("2d", { alpha: true });
    if (!ctx) return null;
    return { canvas, ctx };
  }

  function resizeCanvas() {
    const c = getCanvasCtx();
    if (!c) return;
    const scale = TIER_SPECS[perfTier].scale;
    c.canvas.width = Math.max(120, Math.round(window.innerWidth * scale));
    c.canvas.height = Math.max(120, Math.round(window.innerHeight * scale));
  }

  function seedParticles(kind) {
    const c = getCanvasCtx();
    if (!c) return;
    particles = [];
    const spec = TIER_SPECS[perfTier];
    const W = c.canvas.width || 320;
    const H = c.canvas.height || 480;
    const scale = spec.scale;
    const isRich = kind === "christmas" || kind === "halloween" || kind === "summer";
    const count = isRich ? spec.richCount : spec.otherCount;
    for (let i = 0; i < count; i++) {
      const depth = 0.45 + Math.random() * 0.85; // parallax depth
      const isSpecial = isRich && i % 5 === 0;
      particles.push({
        x: Math.random() * W,
        y: Math.random() * H,
        r: Math.max(1.5, (isSpecial ? 5.2 + Math.random() * 2.8 : 1.8 + Math.random() * 2.6) * depth * scale),
        vx: (Math.random() - 0.5) * (isSpecial ? 0.65 : 0.32) * scale,
        vy:
          (kind === "christmas"
            ? (0.42 + Math.random() * 0.82) * depth
            : -((0.24 + Math.random() * 0.52) * depth)) * scale,
        a: 0.28 + Math.random() * 0.52,
        phase: Math.random() * 6.283,
        twinkleSpd: 0.02 + Math.random() * 0.035,
        depth,
        isSpecial,
      });
    }
  }

  function downgradeTierIfNeeded() {
    if (perfTier === "high") {
      perfTier = "mid";
    } else if (perfTier === "mid") {
      perfTier = "low";
    } else {
      autoDisabledByJank = true;
      if (rafId) {
        cancelAnimationFrame(rafId);
        rafId = null;
      }
      const c = getCanvasCtx();
      if (c) c.ctx.clearRect(0, 0, c.canvas.width, c.canvas.height);
      return;
    }
    slowFrameStreak = 0;
    applyPerfAttr();
    resizeCanvas();
    const theme = ZWUSH_EVENT_THEMES[currentEvent] || ZWUSH_EVENT_THEMES.default;
    seedParticles(theme.particleKind || "voxel");
  }

  function animate(ts) {
    if (document.hidden || !fxEnabled || autoDisabledByJank) {
      rafId = null;
      return;
    }
    const reduced =
      typeof window.matchMedia === "function" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduced) {
      const c0 = getCanvasCtx();
      if (c0) c0.ctx.clearRect(0, 0, c0.canvas.width, c0.canvas.height);
      rafId = null;
      return;
    }

    rafId = requestAnimationFrame(animate);
    if (scrollPaused) return;

    const spec = TIER_SPECS[perfTier];
    const minInterval = 1000 / spec.fps;
    const dt = ts - lastDrawTs;
    if (lastDrawTs && dt < minInterval) return;

    if (lastDrawTs && dt > Math.max(48, minInterval * 2.1)) {
      slowFrameStreak++;
      if (slowFrameStreak >= 10) downgradeTierIfNeeded();
    } else if (slowFrameStreak > 0) {
      slowFrameStreak--;
    }

    const stepFactor = lastDrawTs ? Math.min(2.2, dt / 16.67) : 1;
    lastDrawTs = ts;

    const c = getCanvasCtx();
    if (!c) return;
    const { canvas, ctx } = c;
    const W = canvas.width;
    const H = canvas.height;
    ctx.clearRect(0, 0, W, H);

    const theme = ZWUSH_EVENT_THEMES[currentEvent] || ZWUSH_EVENT_THEMES.default;
    const kind = theme.particleKind || "voxel";
    const isLight = document.documentElement.dataset.theme === "light";
    // Shared organic wind breeze wave so particles drift together naturally
    const wind = Math.sin(ts * 0.00055) * 0.42 * spec.scale;

    for (let i = 0; i < particles.length; i++) {
      const p = particles[i];
      p.phase += p.twinkleSpd * stepFactor;
      const sway = Math.sin(p.phase) * 0.34 * p.depth * spec.scale;
      p.x += (p.vx + sway + (kind === "christmas" ? wind * p.depth : wind * 0.45)) * stepFactor;
      p.y += p.vy * stepFactor;
      if (p.y > H + 14) {
        p.y = -12;
        p.x = Math.random() * W;
      } else if (p.y < -14) {
        p.y = H + 12;
        p.x = Math.random() * W;
      }
      if (p.x > W + 14) p.x = -12;
      else if (p.x < -14) p.x = W + 12;

      const rx = p.x | 0;
      const ry = p.y | 0;
      const rr = Math.max(1, p.r | 0);
      const pulse = 0.65 + 0.35 * Math.sin(p.phase * 1.4);

      if (kind === "christmas") {
        if (p.isSpecial && rr >= 3) {
          // Crisp 8-bit pixel crystal snowflake (+)
          const arm = Math.max(2, (rr * 0.42) | 0);
          const span = arm * 3;
          ctx.globalAlpha = (isLight ? p.a * 0.55 : p.a * 0.85) * pulse;
          ctx.fillStyle = isLight ? "#38BDF8" : "#BAE6FD";
          ctx.fillRect(rx - arm, ry, span, arm);
          ctx.fillRect(rx, ry - arm, arm, span);
          ctx.fillStyle = "#FFFFFF";
          ctx.fillRect(rx, ry, arm, arm);
        } else {
          ctx.globalAlpha = isLight ? p.a * 0.52 : p.a * 0.86;
          ctx.fillStyle = isLight ? "#38BDF8" : "#F0F9FF";
          ctx.fillRect(rx, ry, rr, rr);
        }
      } else if (kind === "halloween") {
        if (p.isSpecial) {
          // Glowing rising campfire / jack-o'-lantern ember with bright core
          ctx.globalAlpha = (isLight ? p.a * 0.55 : p.a * 0.85) * pulse;
          ctx.fillStyle = "#F97316";
          ctx.fillRect(rx, ry, rr, rr);
          ctx.fillStyle = "#FEF08A";
          ctx.fillRect(rx + 1, ry + 1, Math.max(1, rr >> 1), Math.max(1, rr >> 1));
        } else {
          ctx.globalAlpha = (isLight ? p.a * 0.45 : p.a * 0.72) * pulse;
          ctx.fillStyle = i & 1 ? "#A855F7" : "#FB923C";
          ctx.fillRect(rx, ry, rr, rr);
        }
      } else if (kind === "summer") {
        // Shimmering sun-motes & tropical sea-sparkles
        ctx.globalAlpha = (isLight ? p.a * 0.48 : p.a * 0.68) * pulse;
        ctx.fillStyle = p.isSpecial ? "#FEF08A" : i & 1 ? "#F59E0B" : "#22D3EE";
        ctx.fillRect(rx, ry, rr, rr);
        if (p.isSpecial && rr >= 3) {
          ctx.fillStyle = "#FFFFFF";
          ctx.fillRect(rx + 1, ry + 1, Math.max(1, rr >> 1), Math.max(1, rr >> 1));
        }
      } else {
        ctx.globalAlpha = isLight ? p.a * 0.24 : p.a * 0.34;
        ctx.fillStyle = i & 1 ? "#FECD35" : "#94A3B8";
        ctx.fillRect(rx, ry, rr, rr);
      }
    }
    ctx.globalAlpha = 1;
  }

  function startLoop() {
    if (rafId) cancelAnimationFrame(rafId);
    lastDrawTs = 0;
    if (fxEnabled && !document.hidden && !autoDisabledByJank) {
      rafId = requestAnimationFrame(animate);
    } else {
      const c = getCanvasCtx();
      if (c) c.ctx.clearRect(0, 0, c.canvas.width, c.canvas.height);
    }
  }

  const CACHED_THEME_KEY = "zwush_cached_theme_cfg";
  let lastAppliedSig = "";

  function readBootThemeConfig() {
    if (typeof window !== "undefined" && window.__ZWUSH_SERVER_THEME__ && typeof window.__ZWUSH_SERVER_THEME__ === "object") {
      return window.__ZWUSH_SERVER_THEME__;
    }
    try {
      const raw = localStorage.getItem(CACHED_THEME_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === "object") return parsed;
      }
    } catch {}
    const attrEv = document.documentElement.dataset.event;
    if (attrEv && ZWUSH_EVENT_THEMES[attrEv]) {
      return { event: attrEv, fxEnabled: true };
    }
    return { event: "default", fxEnabled: true };
  }

  function applyServerThemeConfig(cfg, options = {}) {
    const safe = cfg && typeof cfg === "object" ? cfg : {};
    let eventKey = String(safe.event || "default").trim().toLowerCase();
    if (eventKey === "winter" || eventKey === "natal") eventKey = "christmas";
    if (eventKey === "spooky" || eventKey === "october") eventKey = "halloween";
    const resolvedEvent = ZWUSH_EVENT_THEMES[eventKey] ? eventKey : "default";
    const nextFx = safe.fxEnabled !== false;

    if (options.persist !== false) {
      try {
        localStorage.setItem(
          CACHED_THEME_KEY,
          JSON.stringify({
            event: resolvedEvent,
            fxEnabled: nextFx,
            symbol: typeof safe.symbol === "string" ? safe.symbol : undefined,
            particleKind: typeof safe.particleKind === "string" ? safe.particleKind : undefined,
            cssVars: safe.cssVars && typeof safe.cssVars === "object" ? safe.cssVars : undefined,
          })
        );
      } catch {}
    }

    const nextSig = JSON.stringify([
      resolvedEvent,
      nextFx,
      safe.symbol || "",
      safe.particleKind || "",
      safe.cssVars || null,
    ]);
    if (lastAppliedSig && nextSig === lastAppliedSig) {
      return;
    }
    lastAppliedSig = nextSig;

    currentEvent = resolvedEvent;
    fxEnabled = nextFx;

    const t = ZWUSH_EVENT_THEMES[currentEvent];
    document.documentElement.dataset.event = currentEvent;
    applyPerfAttr();

    if (safe.cssVars && typeof safe.cssVars === "object") {
      Object.entries(safe.cssVars).forEach(([k, v]) => {
        if (/^--ev-[a-z0-9-]+$/i.test(k) && typeof v === "string") {
          document.documentElement.style.setProperty(k, v);
        }
      });
    }

    const sym = safe.symbol || t.sym || "";
    const symEl = document.getElementById("zwushEventSym");
    if (symEl) {
      symEl.textContent = sym;
      symEl.classList.toggle("hidden", !sym);
    }
    const modalSymEl = document.getElementById("modalSeasonSym");
    if (modalSymEl) {
      modalSymEl.textContent = sym;
      modalSymEl.classList.toggle("hidden", !sym);
    }
    const receiptCornerEl = document.getElementById("receiptSeasonCornerIcon");
    if (receiptCornerEl) {
      receiptCornerEl.textContent = sym;
      receiptCornerEl.classList.toggle("hidden", !sym);
    }
    const sendingIconEl = document.getElementById("qrisPaidSeasonIcon");
    if (sendingIconEl) {
      sendingIconEl.innerHTML = t.sendingIcon || "";
      sendingIconEl.classList.toggle("hidden", !t.sendingIcon);
    }
    const cubeeEl = document.getElementById("zwushCubeeProp");
    if (cubeeEl) cubeeEl.innerHTML = t.cubeeProp || "";
    const skyEl = document.getElementById("zwushDioramaSkyProps");
    if (skyEl) skyEl.innerHTML = t.skyProps || "";
    const islandEl = document.getElementById("zwushDioramaIslandProps");
    if (islandEl) islandEl.innerHTML = t.islandProps || "";
    const navInnerEl = document.getElementById("zwushNavInnerDecor");
    if (navInnerEl) navInnerEl.innerHTML = t.navInner || "";
    const heroOuterTopEl = document.getElementById("zwushHeroOuterTop");
    if (heroOuterTopEl) heroOuterTopEl.innerHTML = t.heroOuterTop || "";
    const topDecorEl = document.getElementById("zwushHeroTopDecor");
    if (topDecorEl) topDecorEl.innerHTML = t.topDecor || "";
    const saleOuterTopEl = document.getElementById("zwushSaleOuterTop");
    if (saleOuterTopEl) saleOuterTopEl.innerHTML = t.saleOuterTop || "";
    const saleInnerEl = document.getElementById("zwushSaleInnerDecor");
    if (saleInnerEl) saleInnerEl.innerHTML = t.saleInner || "";

    lastParticleKind = safe.particleKind || t.particleKind || "voxel";
    if (canvasStarted) {
      resizeCanvas();
      seedParticles(lastParticleKind);
      startLoop();
    } else {
      scheduleCanvasStart();
    }
  }

  function bootCanvasEffects() {
    if (canvasStarted) return;
    canvasStarted = true;
    resizeCanvas();
    seedParticles(lastParticleKind);
    startLoop();
  }

  function scheduleCanvasStart() {
    if (canvasStarted || canvasDeferScheduled) return;
    canvasDeferScheduled = true;
    const trigger = () => {
      if (typeof window.requestIdleCallback === "function") {
        window.requestIdleCallback(() => bootCanvasEffects(), { timeout: 1400 });
      } else {
        setTimeout(() => bootCanvasEffects(), 900);
      }
    };
    if (document.readyState === "complete") {
      setTimeout(trigger, 450);
    } else {
      window.addEventListener("load", () => setTimeout(trigger, 350), { once: true });
    }
  }

  let celebrateRafId = null;

  function isMotionAllowed() {
    if (!fxEnabled || perfTier === "low") return false;
    if (typeof window.matchMedia === "function" && window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      return false;
    }
    return true;
  }

  function triggerVoucherSparkle() {
    const banner = document.getElementById("activeVoucherBanner");
    if (banner && !banner.classList.contains("hidden")) {
      banner.classList.remove("zwush-voucher-pop");
      void banner.offsetWidth;
      banner.classList.add("zwush-voucher-pop");
    }
    if (!isMotionAllowed()) return;
    const anchor = document.getElementById("voucherSparkAnchor");
    if (!anchor) return;
    const t = ZWUSH_EVENT_THEMES[currentEvent] || ZWUSH_EVENT_THEMES.default;
    const colors = t.sparkColors || ZWUSH_EVENT_THEMES.default.sparkColors;
    const count = perfTier === "high" ? 12 : 8;
    for (let i = 0; i < count; i++) {
      const dot = document.createElement("span");
      dot.className = "zwush-spark";
      const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.35;
      const dist = 20 + Math.random() * 30;
      dot.style.left = `${15 + Math.random() * 70}%`;
      dot.style.top = "50%";
      dot.style.background = colors[i % colors.length];
      dot.style.setProperty("--dx", `${Math.cos(angle) * dist}px`);
      dot.style.setProperty("--dy", `${Math.sin(angle) * dist - 10}px`);
      anchor.appendChild(dot);
      setTimeout(() => dot.remove(), 680);
    }
  }

  function stopSuccessCelebration() {
    if (celebrateRafId) {
      cancelAnimationFrame(celebrateRafId);
      celebrateRafId = null;
    }
    const canvas = document.getElementById("modalCelebrateCanvas");
    if (canvas) {
      const ctx = canvas.getContext("2d");
      if (ctx) ctx.clearRect(0, 0, canvas.width, canvas.height);
    }
  }

  function triggerSuccessCelebration() {
    stopSuccessCelebration();
    if (!isMotionAllowed()) return;
    const canvas = document.getElementById("modalCelebrateCanvas");
    const panel = canvas ? canvas.parentElement : null;
    if (!canvas || !panel) return;

    const w = panel.clientWidth || 360;
    const h = panel.clientHeight || 480;
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const t = ZWUSH_EVENT_THEMES[currentEvent] || ZWUSH_EVENT_THEMES.default;
    const colors = t.sparkColors || ZWUSH_EVENT_THEMES.default.sparkColors;
    const cx = w * 0.5;
    const cy = 134;
    const count = perfTier === "high" ? 36 : 22;
    const pts = [];
    for (let i = 0; i < count; i++) {
      const angle = -Math.PI * 0.5 + (Math.random() - 0.5) * Math.PI * 1.45;
      const speed = 2.3 + Math.random() * 4.6;
      pts.push({
        x: cx + (Math.random() - 0.5) * 20,
        y: cy + (Math.random() - 0.5) * 14,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 1.1,
        size: 4 + Math.floor(Math.random() * 3),
        color: colors[i % colors.length],
        crystal: currentEvent === "christmas" && i % 4 === 0,
        bat: currentEvent === "halloween" && i % 9 === 0,
      });
    }

    const startTs = performance.now();
    function frame(ts) {
      const dt = ts - startTs;
      ctx.clearRect(0, 0, w, h);
      if (dt > 1950 || document.hidden) {
        celebrateRafId = null;
        return;
      }
      const alpha = dt > 1300 ? Math.max(0, 1 - (dt - 1300) / 650) : 1;
      ctx.globalAlpha = alpha;
      for (let i = 0; i < pts.length; i++) {
        const p = pts[i];
        p.x += p.vx;
        p.y += p.vy;
        p.vy += currentEvent === "christmas" ? 0.08 : 0.14;
        p.vx *= 0.985;
        const rx = p.x | 0;
        const ry = p.y | 0;
        if (p.crystal) {
          ctx.fillStyle = p.color;
          ctx.fillRect(rx - 3, ry, 9, 3);
          ctx.fillRect(rx, ry - 3, 3, 9);
          ctx.fillStyle = "#FFFFFF";
          ctx.fillRect(rx, ry, 3, 3);
        } else if (p.bat) {
          ctx.fillStyle = "#18181B";
          ctx.fillRect(rx - 5, ry, 4, 3);
          ctx.fillRect(rx + 2, ry, 4, 3);
          ctx.fillRect(rx - 2, ry + 1, 5, 4);
          ctx.fillStyle = "#F97316";
          ctx.fillRect(rx - 1, ry + 2, 1, 1);
          ctx.fillRect(rx + 1, ry + 2, 1, 1);
        } else {
          ctx.fillStyle = p.color;
          ctx.fillRect(rx, ry, p.size, p.size);
        }
      }
      ctx.globalAlpha = 1;
      celebrateRafId = requestAnimationFrame(frame);
    }
    celebrateRafId = requestAnimationFrame(frame);
  }

  function init() {
    if (initialized) return;
    initialized = true;
    applyPerfAttr();

    document.addEventListener("visibilitychange", () => {
      if (document.hidden) {
        if (rafId) {
          cancelAnimationFrame(rafId);
          rafId = null;
        }
        stopSuccessCelebration();
      } else if (fxEnabled && canvasStarted) {
        startLoop();
      }
    });

    window.addEventListener(
      "scroll",
      () => {
        if (perfTier !== "low") return;
        scrollPaused = true;
        if (scrollResumeTimer) clearTimeout(scrollResumeTimer);
        scrollResumeTimer = setTimeout(() => {
          scrollPaused = false;
        }, 120);
      },
      { passive: true }
    );

    window.addEventListener(
      "resize",
      () => {
        if (!canvasStarted) return;
        if (resizeTimer) clearTimeout(resizeTimer);
        resizeTimer = setTimeout(() => {
          resizeCanvas();
          seedParticles(lastParticleKind);
        }, 200);
      },
      { passive: true }
    );

    const bootCfg = readBootThemeConfig();
    applyServerThemeConfig(bootCfg, {
      persist: Boolean(typeof window !== "undefined" && window.__ZWUSH_SERVER_THEME__),
    });
  }

  return {
    init,
    applyServerThemeConfig,
    triggerVoucherSparkle,
    triggerSuccessCelebration,
    stopSuccessCelebration,
  };
}
