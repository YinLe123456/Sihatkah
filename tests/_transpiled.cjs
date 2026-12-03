// virtual-entry
const ILMU_API_URL = "https://api.ilmu.ai/v1/chat/completions";
const ILMU_VISION_MODEL = "ilmu-vision-v1.3";
const USDA_SEARCH_URL = "https://api.nal.usda.gov/fdc/v1/foods/search";
const CORS_HEADERS = {
	"Access-Control-Allow-Origin": "*",
	"Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
	"Access-Control-Allow-Methods": "POST, OPTIONS"
};
function json(body, status = 200) {
	return new Response(JSON.stringify(body), {
		status,
		headers: {
			...CORS_HEADERS,
			"Content-Type": "application/json"
		}
	});
}
const rateBuckets = /* @__PURE__ */ new Map();
function rateLimited(userId) {
	const now = Date.now();
	const windowMs = 6e5;
	const max = 10;
	const hits = (rateBuckets.get(userId) ?? []).filter((t) => now - t < windowMs);
	if (hits.length >= max) return true;
	hits.push(now);
	rateBuckets.set(userId, hits);
	return false;
}
function visionSystemPrompt(answers) {
	let p = `You are a nutrition vision assistant specialised in Malaysian and Singaporean hawker cuisine, as well as common international dishes. The user photographed a meal or drink. Analyse ONLY what is visible (plus the clarification answers provided, if any).

For regional dishes (roti canai, nasi lemak, char kuey teow, laksa, nasi kandar, teh tarik, etc.):
- Identify the DISH first and report it as food_name.
- Decompose into components: the staple (e.g. one piece of flatbread for roti canai) plus ACCOMPANIMENTS (sauces, dhal, sambal, sugar) as SEPARATE ingredients, each with its own weight.
- Sauces/dhal are typically 15-60 g each, not the weight of the whole plate.
- Name components in SIMPLE ENGLISH (e.g. "wheat flatbread (roti canai)", "dhal gravy", "chili sambal", "white rice"), not Malay-only terms.

Return ONLY valid JSON (no markdown) matching exactly:
{"food_name":"<dish name>","serving_label":"<e.g. 1 plate (~350 g)>","ingredients":[{"name":"<component in English>","portion_description":"<e.g. 1 piece>","estimated_grams":<number or null>,"confidence":"high|medium|low"}],"cooking_method":"<fried/steamed/grilled/raw/unknown>","questions":["<question>"...]

Rules:
- estimated_grams = EDIBLE prepared weight of that component alone. If not estimable, use null.
- One physical piece of food must appear exactly once. Never split one item into multiple ingredients, and never also add the dish as a whole when its components are listed.
- Ask about hidden oil/sugar instead of adding ingredients already included in a prepared dish. For roti canai, name the bread "roti canai" and list each visible sauce separately. For an apple, use "apple, raw". Name each prepared component as eaten.
- questions: 0-4 short clarification questions about uncertain items ONLY (number of pieces, sauce/dhal quantity, hidden sugar, milk in drinks). If everything is clear, return [].
- Never output glucose/blood-sugar values. Never output nutrient numbers.

`;
	if (answers && Object.keys(answers).length > 0) p += `The user answered these clarifications from a previous pass: ${JSON.stringify(answers)}. Incorporate them (e.g. set the confirmed piece count or sauce weight) and return questions: [] unless something remains genuinely unclear.`;
	else p += "No clarification answers yet — generate questions for uncertain items.";
	return p;
}
async function callIlmuVision(image, answers) {
	const keys = [Deno.env.get("ILMU_API_KEY"), Deno.env.get("ILMU_API_KEY2")].filter((k) => Boolean(k));
	if (keys.length === 0) throw new Error("VISION_NO_KEY");
	for (const key of keys) {
		const res = await fetch(ILMU_API_URL, {
			method: "POST",
			headers: {
				Authorization: `Bearer ${key}`,
				"Content-Type": "application/json"
			},
			body: JSON.stringify({
				model: ILMU_VISION_MODEL,
				messages: [{
					role: "system",
					content: visionSystemPrompt(answers)
				}, {
					role: "user",
					content: [{
						type: "text",
						text: "Analyse this meal photograph."
					}, {
						type: "image_url",
						image_url: {
							url: image,
							detail: "high"
						}
					}]
				}],
				max_tokens: 900,
				temperature: 0
			})
		});
		if (res.ok) {
			const content = ((await res.json()).choices?.[0]?.message?.content ?? "").replace(/^```(?:json)?\s*/i, "").replace(/\s*```\s*$/, "").trim();
			const parsed = JSON.parse(content);
			if (typeof parsed.food_name !== "string" || !parsed.food_name.trim() || !Array.isArray(parsed.ingredients) || !parsed.ingredients.length || parsed.ingredients.length > 20) throw new Error("VISION_MALFORMED");
			parsed.ingredients = parsed.ingredients.filter((i) => i && typeof i.name === "string" && i.name.trim()).map((i) => ({
				...i,
				portion_description: typeof i.portion_description === "string" ? i.portion_description : "unknown",
				estimated_grams: typeof i.estimated_grams === "number" && Number.isFinite(i.estimated_grams) && i.estimated_grams > 0 && i.estimated_grams < 5e3 ? i.estimated_grams : null
			}));
			if (!parsed.ingredients.length) throw new Error("VISION_MALFORMED");
			parsed.questions = Array.isArray(parsed.questions) ? parsed.questions.filter((q) => typeof q === "string").slice(0, 4) : [];
			return parsed;
		}
		console.error("ILMU API error:", res.status);
		if (res.status === 429) throw new Error("VISION_RATE");
		if (res.status >= 500 || res.status === 401 || res.status === 403) continue;
		throw new Error("VISION_FAILED");
	}
	throw new Error("VISION_FAILED");
}
/** Small text-only ILMU completion used for suitability verification. */
async function ilmuTextComplete(system, user) {
	const keys = [Deno.env.get("ILMU_API_KEY"), Deno.env.get("ILMU_API_KEY2")].filter((k) => Boolean(k));
	if (keys.length === 0) throw new Error("VISION_NO_KEY");
	for (const key of keys) {
		const res = await fetch(ILMU_API_URL, {
			method: "POST",
			headers: {
				Authorization: `Bearer ${key}`,
				"Content-Type": "application/json"
			},
			body: JSON.stringify({
				model: ILMU_VISION_MODEL,
				messages: [{
					role: "system",
					content: system
				}, {
					role: "user",
					content: user
				}],
				max_tokens: 220,
				temperature: 0
			})
		});
		if (res.ok) return ((await res.json()).choices?.[0]?.message?.content ?? "").replace(/^```(?:json)?\s*/i, "").replace(/\s*```\s*$/, "").trim();
		console.error("ILMU API error (verify):", res.status);
		if (res.status === 429) throw new Error("VISION_RATE");
		if (res.status >= 500 || res.status === 401 || res.status === 403) continue;
		throw new Error("VISION_FAILED");
	}
	throw new Error("VISION_FAILED");
}
function emptyNutrients() {
	return {
		kcal: null,
		carbs: null,
		sugar: null,
		sodium: null,
		protein: null,
		fat: null,
		satfat: null,
		fibre: null
	};
}
const CACHE_TTL_MS = 864e5;
const CACHE_MAX = 500;
const lookupCache = /* @__PURE__ */ new Map();
function cacheKey(source, term) {
	return `${source}:${term.toLowerCase().trim()}`;
}
function cacheGet(key) {
	const hit = lookupCache.get(key);
	if (!hit) return void 0;
	if (Date.now() - hit.at > CACHE_TTL_MS) {
		lookupCache.delete(key);
		return;
	}
	console.log(`[CACHE] hit ${key}`);
	return hit.result;
}
function cacheSet(key, result) {
	cacheSetTtl(key, result, CACHE_TTL_MS);
}
/** cacheSet with an explicit TTL — rejections use a short TTL (10 min) so a
*  transient AI misfire or empty query never blocks an ingredient for a day. */
function cacheSetTtl(key, result, ttlMs) {
	if (lookupCache.size >= CACHE_MAX) {
		const oldest = lookupCache.keys().next().value;
		if (oldest !== void 0) lookupCache.delete(oldest);
	}
	lookupCache.set(key, {
		result,
		at: Date.now() - (CACHE_TTL_MS - ttlMs)
	});
}
const DISH_ALIASES = {
	"roti canai": {
		preferredRef: [
			"roti prata plain kosong",
			"roti prata plain",
			"roti canai plain",
			"roti canai kosong",
			"roti prata"
		],
		usda: ["paratha", "parotta"]
	},
	"roti prata": {
		preferredRef: [
			"roti prata plain kosong",
			"roti prata plain",
			"roti canai plain",
			"roti canai kosong",
			"roti prata"
		],
		usda: ["paratha", "parotta"]
	},
	"roti prata egg": {
		preferredRef: ["roti telur", "roti prata egg"],
		usda: ["egg paratha"]
	},
	"roti canai telur": {
		preferredRef: ["roti telur", "roti prata egg"],
		usda: ["egg paratha"]
	},
	"roti telur": {
		preferredRef: ["roti telur", "roti prata egg"],
		usda: ["egg paratha"]
	},
	"char kuey teow": {
		preferredRef: ["char kway teow"],
		usda: ["fried rice noodles"]
	},
	"roti bakar": {
		preferredRef: [],
		usda: ["toast bread"]
	},
	"nasi lemak": {
		preferredRef: ["nasi lemak"],
		usda: ["coconut rice"]
	},
	"nasi goreng": {
		preferredRef: ["nasi goreng"],
		usda: ["fried rice"]
	},
	"mee goreng": {
		preferredRef: ["mee goreng"],
		usda: ["fried noodles"]
	},
	"char kway teow": {
		preferredRef: ["char kway teow", "kway teow"],
		usda: ["fried rice noodles"]
	},
	"kway teow": {
		preferredRef: ["kway teow"],
		usda: ["rice noodle"]
	},
	"nasi kandar": {
		preferredRef: [],
		usda: ["rice curry"]
	},
	"laksa": {
		preferredRef: ["laksa", "penang laksa"],
		usda: ["noodle soup"]
	},
	"mee rebus": {
		preferredRef: ["mee rebus"],
		usda: ["noodles gravy"]
	},
	"mee siam": {
		preferredRef: ["mee siam"],
		usda: ["rice noodles gravy"]
	},
	"mee soto": {
		preferredRef: ["mee soto", "soto"],
		usda: ["noodle soup chicken"]
	},
	"soto": {
		preferredRef: ["soto"],
		usda: ["chicken soup"]
	},
	"teh tarik": {
		preferredRef: [],
		usda: ["milk tea"]
	},
	"satay": {
		preferredRef: [],
		usda: ["grilled meat skewers"]
	},
	"sate": {
		preferredRef: [],
		usda: ["grilled meat skewers"]
	},
	"rendang": {
		preferredRef: ["rendang"],
		usda: ["beef curry"]
	},
	"nasi ayam": {
		preferredRef: ["chicken rice"],
		usda: ["chicken rice"]
	},
	"chicken rice": {
		preferredRef: ["chicken rice"],
		usda: ["chicken rice"]
	},
	"nasi briyani": {
		preferredRef: ["nasi biryani", "biryani"],
		usda: ["biryani"]
	},
	"biryani": {
		preferredRef: ["nasi biryani", "biryani"],
		usda: ["biryani"]
	},
	"murtabak": {
		preferredRef: ["murtabak"],
		usda: ["stuffed pancake meat"]
	},
	"roti john": {
		preferredRef: ["roti john"],
		usda: ["stuffed bread meat"]
	},
	"naan": {
		preferredRef: ["naan"],
		usda: ["naan bread"]
	},
	"chapati": {
		preferredRef: ["chapati"],
		usda: ["chapati"]
	},
	"lor mee": {
		preferredRef: ["lor mee"],
		usda: ["noodles gravy"]
	},
	"wonton mee": {
		preferredRef: ["wonton mee"],
		usda: ["noodles pork"]
	},
	"hokkien mee": {
		preferredRef: ["hokkien mee"],
		usda: ["fried noodles shrimp"]
	},
	"bee hoon": {
		preferredRef: ["bee hoon"],
		usda: ["rice vermicelli"]
	},
	"maggi goreng": {
		preferredRef: [],
		usda: ["fried instant noodles"]
	},
	"curry puff": {
		preferredRef: ["curry puff"],
		usda: ["curry puff"]
	},
	"bak chang": {
		preferredRef: ["bak chang"],
		usda: ["rice dumpling"]
	},
	"lontong": {
		preferredRef: ["lontong"],
		usda: ["rice cake coconut"]
	},
	"ayam goreng": {
		preferredRef: ["ayam goreng"],
		usda: ["fried chicken"]
	},
	"porridge": {
		preferredRef: ["porridge"],
		usda: ["rice porridge"]
	},
	"bubur": {
		preferredRef: ["porridge"],
		usda: ["rice porridge"]
	}
};
/** Naive singular form for token comparison ('apples' -> 'apple'). */
function singularise(w) {
	if (w.endsWith("ies")) return w.slice(0, -3) + "y";
	if (w.endsWith("sses")) return w.slice(0, -2);
	if (w.endsWith("s") && !w.endsWith("ss") && w.length > 3) return w.slice(0, -1);
	return w;
}
function normalizeName(name) {
	return name.toLowerCase().replace(/[^a-z0-9\p{L}]+/gu, " ").trim().replace(/\s+/g, " ");
}
function findDishAlias(name) {
	const lower = ` ${normalizeName(name)} `;
	for (const dish of Object.keys(DISH_ALIASES).sort((a, b) => b.length - a.length)) if (lower.includes(` ${normalizeName(dish)} `)) return {
		dish,
		entry: DISH_ALIASES[dish]
	};
	return null;
}
/**
* Candidate scoring for a regional reference row against a target name:
* token overlap + alias containment. Returns a 0..1 similarity score.
*/
function refSimilarity(target, refName) {
	const t = normalizeName(target), r = normalizeName(refName);
	if (!t || !r) return 0;
	if (t === r) return 1;
	const plain = (x) => x.replace(/\b(plain|kosong)\b/g, "").replace(/\s+/g, " ").trim();
	if (plain(t) === plain(r)) return .97;
	return 0;
}
const REF_COLUMNS = "*";
const rowToResult = (row) => ({
	per100g: {
		kcal: row.kcal_per_100g,
		carbs: row.carbs_per_100g,
		sugar: row.sugar_per_100g,
		sodium: row.sodium_per_100g,
		protein: row.protein_per_100g,
		fat: row.fat_per_100g,
		satfat: row.satfat_per_100g,
		fibre: row.fibre_per_100g
	},
	source: `${row.food_name} (${row.external_id?.startsWith("hawker:") ? "Singapore regional reference" : row.estimation_method === "published" ? "published reference" : row.estimation_method === "recipe-estimate" ? "recipe-based estimate" : row.estimation_method === "converted" ? "regional reference" : "reviewed reference; method unspecified"})${row.source_name ? ` — ${row.source_name}` : ""}`,
	kind: "myfcd",
	prepared: true
});
/**
* Look for a verified regional WHOLE-DISH reference matching the dish name or
* its aliases. Only rows with a similarity ≥ 0.5 are considered; the scanner
* uses the best one and the matching components are then excluded.
*/
async function loadRegionalReferences(supabase) {
	const rows = [];
	for (let offset = 0; offset < 1e4; offset += 500) {
		const { data, error } = await supabase.from("food_reference").select(REF_COLUMNS).eq("verification_status", "verified").order("id").range(offset, offset + 499);
		if (error) {
			console.error("[REF-ERR]", error.code, error.message);
			break;
		}
		rows.push(...data ?? []);
		if (!data || data.length < 500) break;
	}
	const eligible = rows.filter((r) => r.estimation_method !== "ai-unverified" || r.external_id?.startsWith("hawker:") || r.external_id?.startsWith("myfcd:"));
	console.log(`[DISH] verified rows=${rows.length}, eligible=${eligible.length}`);
	return eligible;
}
function regionalDishLookup(rows, names) {
	const targets = [];
	for (const n of names) {
		targets.push(n);
		const alias = findDishAlias(n);
		if (alias) targets.push(...alias.entry.preferredRef);
	}
	let best = null;
	for (const row of rows) {
		const refNames = [
			row.food_name,
			row.name_en,
			row.name_ms,
			...Array.isArray(row.aliases) ? row.aliases : []
		].filter((n) => typeof n === "string" && !!n);
		for (const target of targets) for (const ref of refNames) {
			const similarity = refSimilarity(target, ref);
			if (!similarity) continue;
			const score = similarity * (row.estimation_method === "recipe-estimate" ? .75 : 1);
			if (!best || score > best.score) best = {
				row,
				score,
				target
			};
		}
	}
	if (!best) return null;
	console.log(`[MATCH] regional ${best.row.food_name} via ${best.target}`);
	return {
		result: rowToResult(best.row),
		matchedName: best.row.food_name,
		row: best.row,
		matchedVia: best.target
	};
}
const USDA_DATA_TYPES = [
	"Foundation",
	"SR Legacy",
	"Survey (FNDDS)"
];
const NUTRIENT_IDS = {
	1008: "kcal",
	1005: "carbs",
	1063: "sugar",
	2e3: "sugar",
	1093: "sodium",
	1003: "protein",
	1004: "fat",
	1258: "satfat",
	1079: "fibre"
};
function nutrientsFromUsdaFood(food) {
	const per100g = emptyNutrients();
	for (const n of food.foodNutrients ?? []) {
		if (n.nutrientId === 1062) continue;
		const key = NUTRIENT_IDS[n.nutrientId];
		const unit = n.unitName?.toLowerCase();
		if (key && typeof n.value === "number" && Number.isFinite(n.value) && n.value >= 0 && (key === "kcal" ? unit === "kcal" : key === "sodium" ? unit === "mg" : unit === "g")) {
			if (per100g[key] === null) per100g[key] = n.value;
		}
	}
	if (per100g.kcal === null) {
		for (const n of food.foodNutrients ?? []) if (n.nutrientId === 1062 && typeof n.value === "number" && n.unitName?.toUpperCase() === "KJ") {
			per100g.kcal = Math.round(n.value / 4.184 * 10) / 10;
			break;
		}
	}
	if (per100g.kcal === null && per100g.carbs !== null && per100g.protein !== null && per100g.fat !== null) per100g.kcal = Math.round(4 * per100g.carbs + 4 * per100g.protein + 9 * per100g.fat);
	return per100g;
}
async function usdaSearchOnce(apiKey, query) {
	const url = new URL(USDA_SEARCH_URL);
	url.searchParams.set("api_key", apiKey);
	const res = await fetch(url.toString(), {
		method: "POST",
		headers: { "Content-Type": "application/json" },
		body: JSON.stringify({
			query,
			dataType: USDA_DATA_TYPES,
			pageSize: 50
		})
	});
	if (!res.ok) {
		const body = await res.text().catch(() => "");
		return {
			foods: [],
			hits: 0,
			status: res.status,
			body
		};
	}
	const data = await res.json();
	return {
		foods: data.foods ?? [],
		hits: data.totalHits ?? 0,
		status: 200
	};
}
const BAD_PREPARATION = [
	"candied",
	"dehydrated",
	"powder",
	"dried",
	"benedict",
	"creamed",
	"deviled",
	"pickled",
	"glazed",
	"sweetened",
	"baby",
	"fried pie",
	"flavored",
	"flavoured",
	"drink",
	"juice cocktail",
	"pie filling"
];
/**
* Rank USDA candidates: prefer (1) no mismatched preparation words,
* (2) all target tokens present, (3) generic over specific (shortest
* description). Verified live: "Apple, raw" beats "Apple, candied".
*/
function rankCandidates(foods, target) {
	const tl = normalizeName(target);
	const words = normalizeName(target).split(" ").map(singularise);
	const rejected = [
		"cracker",
		"crackers",
		"enchilada",
		"cookie",
		"candy",
		"juice",
		"pie",
		"cake",
		"chips",
		"flavored",
		"flavoured",
		"baby food",
		"tortilla",
		"snack",
		"dry mix",
		"sauce mix"
	];
	return foods.flatMap((food) => {
		const d = normalizeName(food.description);
		if (BAD_PREPARATION.some((b) => d.includes(b) && !tl.includes(b))) return [];
		if (rejected.some((b) => d.includes(b) && !tl.includes(b))) return [];
		if (!words.every((w) => d.split(" ").map(singularise).includes(w))) return [];
		if (/\b(apple|banana|orange|mango|papaya|watermelon)\b/.test(tl) && !/\b(juice|dried|cooked|fried|sauce|salad)\b/.test(tl) && /\b(cooked|fried|sauce|salad|baked|canned|sweetened|dried|juice)\b/.test(d)) return [];
		if (tl.includes("paratha") && /\b(stuffed|egg|potato|sweet)\b/.test(d) && !/\b(stuffed|egg|potato|sweet)\b/.test(tl)) return [];
		if (tl.includes("cooked") && /\b(raw|uncooked|dry)\b/.test(d)) return [];
		const nutrition = nutrientsFromUsdaFood(food);
		if (!Object.values(nutrition).some((v) => v !== null)) return [];
		return [{
			food,
			score: (d === tl ? 100 : 0) + (d.startsWith(tl) ? 20 : 0) + (/\braw\b/.test(d) && /\braw\b/.test(tl) ? 15 : 0) + (food.dataType === "SR Legacy" ? 5 : 0) - d.length / 100
		}];
	}).sort((a, b) => b.score - a.score).map((x) => x.food);
}
const MS_TO_EN = {
	nasi: "rice",
	beras: "rice",
	pulut: "glutinous rice",
	ayam: "chicken",
	daging: "beef",
	kambing: "goat meat",
	lembu: "beef",
	ikan: "fish",
	udang: "shrimp",
	sotong: "squid",
	telur: "egg",
	santan: "coconut milk",
	sambal: "chili sauce",
	cili: "chili pepper",
	cabai: "chili pepper",
	kacang: "peanut",
	timun: "cucumber",
	sayur: "vegetable",
	kangkung: "water spinach",
	bayam: "spinach",
	taugeh: "bean sprouts",
	tauge: "bean sprouts",
	mee: "noodle",
	mi: "noodle",
	bihun: "rice vermicelli",
	kuetiau: "rice noodle",
	kwayteow: "rice noodle",
	kuih: "cake",
	kueh: "cake",
	goreng: "fried",
	rebus: "boiled",
	bakar: "grilled",
	kukus: "steamed",
	minyak: "cooking oil",
	gula: "sugar",
	garam: "salt",
	kelapa: "coconut",
	pisang: "banana",
	tembikai: "watermelon",
	teh: "tea",
	kopi: "coffee",
	susu: "milk",
	kuah: "gravy",
	gulai: "curry",
	kari: "curry",
	asam: "tamarind"
};
function usdaQueryVariants(name) {
	const lower = normalizeName(name);
	const alias = findDishAlias(lower);
	if (alias) return [...new Set(alias.entry.usda)];
	const translated = lower.split(" ").map((w) => MS_TO_EN[w] ?? w).join(" ");
	const cleaned = translated.replace(/\b(fresh|whole|sliced|diced|medium|large|small|piece|pieces|red|green)\b/g, "").replace(/\s+/g, " ").trim();
	if (/^(?:raw )?(?:apple|apples)(?: raw)?$/.test(cleaned)) return ["apple raw", "apple"];
	if (/^(?:raw )?(?:banana|bananas)(?: raw)?$/.test(cleaned)) return ["banana raw", "banana"];
	if (/^(?:plain )?(?:cooked )?(?:white )?rice(?: cooked)?$/.test(cleaned)) return ["rice white cooked", "rice cooked"];
	if (/^(?:hard )?(?:boiled egg|egg boiled|hard boiled egg)$/.test(cleaned)) return ["egg hard boiled", "egg cooked hard boiled"];
	if (/\b(dhal|dal|dahl)\b/.test(lower)) return ["lentil curry", "lentils cooked"];
	if (/\bsambal\b/.test(lower)) return ["sambal"];
	if (/\b(curry|kari)\b/.test(lower) && /\b(sauce|gravy|kuah)\b/.test(lower)) return ["curry sauce", "curry gravy"];
	return [.../* @__PURE__ */ new Set([
		cleaned,
		translated,
		lower
	])].filter((q) => q.length >= 3);
}
function isExactMatch(target, candidate) {
	return rankCandidates([{
		description: candidate,
		dataType: "SR Legacy",
		foodNutrients: [{
			nutrientId: 1008,
			nutrientName: "Energy",
			unitName: "KCAL",
			value: 1
		}]
	}], target).length > 0;
}
const verifySystem = `You verify whether a candidate nutrition-database food is a suitable reference for an actual food item.
Answer ONLY with JSON: {"suitable":true|false,"reason":"<short>"}
Unsuitable when: different food category (crackers vs flatbread; enchilada sauce vs chili sambal), candy/dessert vs staple, drink vs food, raw vs prepared when it matters nutritionally, or the match exists only because words overlap.`;
async function verifySuitability(target, candidate, candidateKind) {
	if (isExactMatch(target, candidate)) {
		console.log(`[VERIFY] "${candidate}" for "${target}" -> OK (exact match, no AI call)`);
		return {
			suitable: true,
			reason: "exact match"
		};
	}
	try {
		const content = await ilmuTextComplete(verifySystem, `Food item: "${target}"\nCandidate reference: "${candidate}" (${candidateKind})\nIs the candidate a suitable nutrition reference for the food item?`);
		const parsed = JSON.parse(content);
		const suitable = parsed.suitable === true;
		console.log(`[VERIFY] "${candidate}" for "${target}" -> ${suitable ? "OK" : "REJECT"} (${parsed.reason ?? ""})`);
		return {
			suitable,
			reason: parsed.reason ?? ""
		};
	} catch (err) {
		console.warn("[VERIFY-ERR] suitability unavailable");
		return {
			suitable: false,
			reason: "candidate could not be validated"
		};
	}
}
async function usdaLookup(ingredientName, doVerify) {
	const apiKey = Deno.env.get("USDA_API_KEY");
	if (!apiKey) {
		console.error("[USDA-ERR] USDA_API_KEY secret is not configured");
		throw new Error("USDA_LOOKUP_ERROR: missing USDA_API_KEY");
	}
	const queries = usdaQueryVariants(ingredientName);
	if (queries.length === 0) {
		console.log(`[NO-MATCH] "${ingredientName}" (no usable search terms)`);
		return null;
	}
	for (const q of queries.slice(0, 5)) {
		const key = cacheKey("usda", `${ingredientName}|${q}`);
		const cached = cacheGet(key);
		if (cached) return cached;
		const { foods, hits, status } = await usdaSearchOnce(apiKey, q);
		console.log(`[USDA] query=${q} status=${status} hits=${hits}`);
		if (status !== 200) throw new Error(`USDA_LOOKUP_ERROR: HTTP ${status}`);
		for (const food of rankCandidates(foods, q).slice(0, 4)) {
			const originalMatch = isExactMatch(ingredientName, food.description);
			const canonical = /^(apple raw|apple|banana raw|banana|rice white cooked|rice cooked|egg hard boiled|egg cooked hard boiled|paratha|parotta|egg paratha|lentil curry|sambal|curry sauce|curry gravy)$/.test(q);
			if (q === "lentils cooked" && /dhal|dal|dahl/i.test(ingredientName)) continue;
			if (doVerify && !originalMatch && !canonical) {
				if (!(await verifySuitability(ingredientName, food.description, `USDA ${food.dataType}`)).suitable) continue;
			}
			const result = {
				per100g: nutrientsFromUsdaFood(food),
				source: `${food.description} (USDA ${food.dataType})`,
				kind: "usda",
				prepared: true
			};
			cacheSet(key, result);
			console.log(`[MATCH] ${ingredientName} -> ${food.description}`);
			return result;
		}
	}
	console.log(`[NO-MATCH] ${ingredientName}`);
	return null;
}
function gramsFor(ing) {
	if (typeof ing.estimated_grams === "number" && Number.isFinite(ing.estimated_grams) && ing.estimated_grams > 0 && ing.estimated_grams < 5e3) return ing.estimated_grams;
	const m = /(\d{1,4}(?:\.\d+)?)\s*g\b/.exec(ing.portion_description);
	if (m) {
		const grams = Number(m[1]);
		if (grams > 0 && grams < 5e3) return grams;
	}
	return null;
}
function computeConfidence(items, apiErrorCount, unmatchedCount, totalCount) {
	if (totalCount === 0) return {
		level: "low",
		score: 0,
		factors: "no components detected"
	};
	const completenessWeighted = items.reduce((acc, it) => acc + it.matchQuality, 0) / totalCount;
	const portionCertainty = items.reduce((acc, it) => acc + (it.grams === null ? .2 : it.portionConfidence), 0) / totalCount;
	const dataCompleteness = items.reduce((acc, it) => acc + it.matchedNutrients / 8, 0) / totalCount;
	const coverage = Math.min(matchedShare(totalCount, unmatchedCount, apiErrorCount), items.filter((it) => it.grams !== null && it.matchedNutrients > 0).length / totalCount);
	const score = .4 * completenessWeighted + .25 * portionCertainty + .2 * dataCompleteness + .15 * coverage - (apiErrorCount > 0 ? .15 : 0);
	const final = Math.max(0, Math.min(1, score));
	return {
		level: coverage < 1 ? "low" : final >= .75 ? "high" : final >= .5 ? "medium" : "low",
		score: Math.round(final * 100) / 100,
		factors: `match quality ${(completenessWeighted * 100).toFixed(0)}%, portion certainty ${(portionCertainty * 100).toFixed(0)}%, data completeness ${(dataCompleteness * 100).toFixed(0)}%, coverage ${(coverage * 100).toFixed(0)}%`
	};
}
function matchedShare(total, unmatched, apiErrors) {
	if (total === 0) return 0;
	return Math.max(0, (total - unmatched - apiErrors) / total);
}
const portionConfidenceFrom = (c) => c === "high" ? 1 : c === "medium" ? .7 : .4;
Deno.serve(async (req) => {
	if (req.method === "OPTIONS") return new Response("ok", { headers: CORS_HEADERS });
	if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);
	const authHeader = req.headers.get("Authorization");
	if (!authHeader?.startsWith("Bearer ")) return json({ error: "Missing authorization header" }, 401);
	const supabase = createClient(Deno.env.get("SUPABASE_URL"), Deno.env.get("SUPABASE_ANON_KEY"), { global: { headers: { Authorization: authHeader } } });
	const { data: { user } } = await supabase.auth.getUser();
	if (!user) return json({ error: "Invalid or expired session" }, 401);
	if (rateLimited(user.id)) return json({ error: "Too many analyses. Please wait a few minutes and try again." }, 429);
	let body;
	try {
		body = await req.json();
	} catch {
		return json({ error: "Invalid JSON body" }, 400);
	}
	if (body.mode === "search") {
		const q = (body.query ?? "").trim().slice(0, 160);
		if (q.length < 2) return json({ results: [] });
		try {
			const ref = regionalDishLookup(await loadRegionalReferences(supabase), [q])?.result ?? await usdaLookup(q, false);
			return json({
				results: ref ? [{
					description: ref.source,
					dataType: ref.kind,
					per100g: ref.per100g
				}] : [],
				matched: !!ref
			});
		} catch (err) {
			console.error("[SEARCH-ERR]", err instanceof Error ? err.message : "lookup failed");
			return json({ error: "Reference search failed. Check the nutrition provider configuration." }, 502);
		}
	}
	if (body.skipVision && (!Array.isArray(body.ingredients) || !body.ingredients.length || body.ingredients.length > 20)) return json({ error: "Provide 1–20 food components." }, 400);
	if (body.consent !== true) return json({ error: "User consent required for image processing" }, 403);
	if (!body.skipVision && (!body.image || !/^data:image\/(png|jpe?g|webp);base64,[A-Za-z0-9+/=]+$/.test(body.image))) return json({ error: "Image must be a base64 PNG/JPEG/WebP data URI" }, 400);
	if (body.image && body.image.length > 83886080 / 3) return json({ error: "Image too large" }, 413);
	try {
		let vision;
		if (body.skipVision && body.ingredients?.length) vision = {
			food_name: body.foodName ?? "Meal",
			serving_label: "as edited",
			ingredients: body.ingredients.map((i) => ({
				name: i.name,
				portion_description: i.portion_description ?? "as served",
				estimated_grams: i.estimated_grams ?? null,
				confidence: "high"
			})),
			cooking_method: "unknown",
			questions: []
		};
		else vision = await callIlmuVision(body.image, body.answers ?? null);
		const regionalRows = await loadRegionalReferences(supabase);
		const dishMatch = regionalDishLookup(regionalRows, [vision.food_name]);
		const accompaniment = /\b(sauce|gravy|sambal|dhal|dal|dahl|soup|broth|kurma|kari|curry)\b/i;
		const stapleIndex = vision.ingredients.findIndex((i) => !accompaniment.test(i.name) && (dishMatch && regionalDishLookup(regionalRows, [i.name])?.row.id === dishMatch.row.id || /roti canai|roti prata/i.test(vision.food_name) && /roti|prata|flatbread|paratha|parotta/i.test(i.name)));
		const items = [];
		const sources = [];
		const apiErrors = [];
		const unmatched = [];
		const partialNotes = [];
		const totals = {
			kcal: 0,
			carbs: 0,
			sugar: 0,
			sodium: 0,
			protein: 0,
			fat: 0,
			satfat: 0,
			fibre: 0
		};
		const covered = [];
		function addContribution(label, grams, ref, matchQuality, portionConfidence) {
			if (grams !== null) {
				const adjusted = ref.per100g;
				let matchedNutrients = 0;
				for (const k of Object.keys(adjusted)) {
					const v = adjusted[k];
					if (v !== null) {
						totals[k] += v * grams / 100;
						if (!covered.includes(k)) covered.push(k);
						matchedNutrients++;
					}
				}
				items.push({
					name: label,
					grams,
					portionConfidence,
					matchQuality,
					matchedNutrients,
					source: ref.source,
					kcalContribution: adjusted.kcal === null ? null : Math.round(adjusted.kcal * grams / 100),
					weightUsedG: grams,
					per100g: adjusted
				});
				if (!sources.includes(ref.source)) sources.push(ref.source);
			} else {
				items.push({
					name: label,
					grams: null,
					portionConfidence,
					matchQuality,
					matchedNutrients: 0,
					source: ref.source,
					kcalContribution: null,
					weightUsedG: null,
					per100g: null
				});
				partialNotes.push(`${label}: portion weight unknown — excluded from totals (not zero)`);
			}
		}
		for (let i = 0; i < vision.ingredients.length; i++) {
			const ing = vision.ingredients[i];
			let grams = gramsFor(ing);
			let pConf = portionConfidenceFrom(ing.confidence);
			try {
				const local = i === stapleIndex && dishMatch ? dishMatch : regionalDishLookup(regionalRows, [ing.name]);
				const lookupName = /roti canai|roti prata/i.test(vision.food_name) && /roti|flatbread|prata|paratha|parotta/i.test(ing.name) && !accompaniment.test(ing.name) ? vision.food_name : ing.name;
				if (grams === null && local?.row.serving_weight_g && /roti|prata|paratha/i.test(ing.name)) {
					const desc = ing.portion_description.toLowerCase();
					const count = /\b(\d+|one|two|three)\s*(?:pieces?|pcs?|roti|prata)\b/.exec(desc)?.[1];
					if (count) {
						const n = {
							one: 1,
							two: 2,
							three: 3
						}[count] ?? Number(count);
						if (n > 0 && n <= 10) {
							grams = n * Number(local.row.serving_weight_g);
							pConf = .4;
							ing.estimated_grams = grams;
							ing.portion_description += " (reference serving weight; confirm)";
						}
					}
				}
				if (grams !== null) ing.estimated_grams = grams;
				const ref = local?.result ?? await usdaLookup(lookupName, true);
				if (!ref) {
					unmatched.push(ing.name);
					partialNotes.push(`${ing.name}: no suitable reference data`);
					items.push({
						name: ing.name,
						grams,
						portionConfidence: pConf,
						matchQuality: 0,
						matchedNutrients: 0,
						source: null,
						kcalContribution: null,
						weightUsedG: grams,
						per100g: null
					});
					continue;
				}
				const matchQuality = local?.row.estimation_method === "recipe-estimate" ? .65 : ref.kind === "myfcd" ? .95 : .8;
				addContribution(ing.name, grams, ref, matchQuality, pConf);
			} catch (lookupErr) {
				const msg = lookupErr instanceof Error ? lookupErr.message : String(lookupErr);
				if (msg.startsWith("USDA_LOOKUP_ERROR:")) {
					apiErrors.push(`${ing.name} (${msg.slice(0, 120)})`);
					console.error(`[LOOKUP-ERR] "${ing.name}": USDA API failure — NOT a food mismatch:`, msg.slice(0, 200));
				} else {
					unmatched.push(ing.name);
					partialNotes.push(`${ing.name}: no suitable reference data`);
				}
			}
		}
		console.log(`[SUMMARY] dish="${vision.food_name}" components=${vision.ingredients.length} dishMatch=${dishMatch ? "yes" : "no"} matched=${items.filter((x) => x.per100g).length} unmatched=${unmatched.length} apiErrors=${apiErrors.length}`);
		const completeNutrient = (key) => covered.includes(key) && items.filter((x) => x.per100g && x.grams !== null).every((x) => x.per100g[key] !== null);
		const nutrition = {
			kcal: completeNutrient("kcal") ? Math.round(totals.kcal) : null,
			carbs: completeNutrient("carbs") ? Math.round(totals.carbs * 10) / 10 : null,
			sugar: completeNutrient("sugar") ? Math.round(totals.sugar * 10) / 10 : null,
			sodium: completeNutrient("sodium") ? Math.round(totals.sodium) : null,
			protein: completeNutrient("protein") ? Math.round(totals.protein * 10) / 10 : null,
			fat: completeNutrient("fat") ? Math.round(totals.fat * 10) / 10 : null,
			satfat: completeNutrient("satfat") ? Math.round(totals.satfat * 10) / 10 : null,
			fibre: completeNutrient("fibre") ? Math.round(totals.fibre * 10) / 10 : null
		};
		const confidence = computeConfidence(items.map((it) => ({
			matchQuality: it.matchQuality,
			grams: it.grams,
			portionConfidence: it.portionConfidence,
			matchedNutrients: it.matchedNutrients
		})), apiErrors.length, unmatched.length, Math.max(1, vision.ingredients.length));
		console.log(`[CONF] ${confidence.level} (${confidence.score}) — ${confidence.factors}`);
		const matchedCount = items.filter((x) => x.per100g && x.grams !== null && x.matchedNutrients > 0).length;
		const coverage = matchedCount / Math.max(1, vision.ingredients.length);
		const isPartial = coverage < 1 || unmatched.length > 0 || partialNotes.length > 0;
		const uncertainty = isPartial || apiErrors.length > 0 || confidence.level === "low" ? "high" : confidence.level === "high" ? "low" : "medium";
		const confirmQuestions = vision.questions ?? [];
		return json({
			foodName: vision.food_name,
			servingLabel: vision.serving_label,
			cookingMethod: vision.cooking_method,
			ingredients: vision.ingredients,
			questions: confirmQuestions,
			nutritionPerServing: nutrition,
			/** True when only some components matched — UI must show "Partial Estimate". */
			partial: isPartial,
			/** Fraction of components contributing data (0..1). */
			coverage: Math.round(coverage * 100) / 100,
			/** Per-item matched-reference breakdown for display. */
			itemBreakdown: items.map((it) => ({
				name: it.name,
				weightUsedG: it.weightUsedG,
				source: it.source,
				kcalContribution: it.kcalContribution,
				per100g: it.per100g
			})),
			sources,
			matchedIngredients: matchedCount,
			totalIngredients: vision.ingredients.length,
			unmatchedIngredients: unmatched,
			apiErrors,
			partialNotes,
			confidence,
			uncertainty,
			disclaimer: "Estimates from approved regional and USDA reference databases are approximations, not measurements. Missing values mean no suitable reference data was found — they are not zero. Never use in place of medical or dietetic advice.",
			model: ILMU_VISION_MODEL
		});
	} catch (err) {
		const msg = err instanceof Error ? err.message : String(err);
		if (msg === "VISION_NO_KEY") return json({ error: "Vision service is not configured. Please contact support." }, 503);
		if (msg === "VISION_RATE") return json({ error: "Vision service is busy. Please try again in a moment." }, 429);
		if (msg.startsWith("VISION_")) return json({ error: "Could not analyse the photo. Try a clearer shot or enter the meal manually." }, 502);
		console.error("analyse-food failure:", err instanceof Error ? err.message.replace(/api_key=[^&\s]+/g, "api_key=[redacted]") : "unknown error");
		return json({ error: "Food analysis failed. Please try again later." }, 502);
	}
});
