import type { Difficulty, Equipment, Exercise, Muscle } from "./types";

// Demo copy of the verified exercise catalog. It is only used when GET /api/exercises
// is not reachable, so the library and tracker can be shown without the backend.
// Instructions: steps separated by "\n".

function ex(
  id: string, name: string, nameTr: string, primaryMuscle: Muscle, secondaryMuscles: Muscle[],
  movementPattern: string, equipment: Equipment, difficultyTier: Difficulty, stressedJoints: string[],
  steps: [string, string, string], stepsTr: [string, string, string],
): Exercise {
  return {
    id, name, nameTr, primaryMuscle, secondaryMuscles, movementPattern, equipment, difficultyTier, stressedJoints,
    instructions: steps.join("\n"), instructionsTr: stepsTr.join("\n"), videoUrl: null,
  };
}

export const CATALOG: Exercise[] = [
  // CHEST
  ex("ex-bench", "Barbell Bench Press", "Barbell Bench Press", "CHEST", ["TRICEPS", "SHOULDERS"], "HORIZONTAL_PUSH", "BARBELL", 2, ["shoulder", "elbow"],
    ["Lie on the bench with eyes under the bar and feet flat.", "Lower the bar under control to mid-chest, shoulder blades pulled back.", "Press up and slightly back until the arms are straight."],
    ["Gözler barın altında, ayaklar yerde olacak şekilde sehpaya uzan.", "Kürek kemiklerini geride tutarak barı kontrollü şekilde göğsün ortasına indir.", "Kollar düzleşene kadar barı yukarı ve hafif geriye it."]),
  ex("ex-db-bench", "Dumbbell Bench Press", "Dumbbell Bench Press", "CHEST", ["TRICEPS", "SHOULDERS"], "HORIZONTAL_PUSH", "DUMBBELL", 1, ["shoulder"],
    ["Sit with dumbbells on your thighs, then lie back and bring them over your chest.", "Lower until the elbows are slightly below the bench.", "Press the dumbbells up and together without clanging them."],
    ["Dumbbell'lar dizlerinde otur, sonra uzanıp onları göğsünün üstüne getir.", "Dirsekler sehpanın biraz altına inene kadar indir.", "Dumbbell'ları çarpıştırmadan yukarı ve birbirine doğru it."]),
  ex("ex-incline-db", "Incline Dumbbell Press", "Eğimli Dumbbell Press", "CHEST", ["SHOULDERS", "TRICEPS"], "HORIZONTAL_PUSH", "DUMBBELL", 2, ["shoulder"],
    ["Set the bench to 30–45 degrees.", "Lower the dumbbells to upper-chest level with elbows at about 45°.", "Press up until the arms are straight over the shoulders."],
    ["Sehpayı 30–45 dereceye ayarla.", "Dirsekler yaklaşık 45° açıda, dumbbell'ları üst göğüs hizasına indir.", "Kollar omuzların üstünde düzleşene kadar it."]),
  ex("ex-pushup", "Push-Up", "Şınav", "CHEST", ["TRICEPS", "SHOULDERS", "CORE"], "HORIZONTAL_PUSH", "BODYWEIGHT", 1, ["shoulder", "wrist"],
    ["Hands slightly wider than shoulders, body in one straight line.", "Lower your chest close to the floor.", "Push back up while keeping hips in line."],
    ["Eller omuzlardan biraz geniş, vücut tek düz çizgide.", "Göğsünü yere yakın olana kadar indir.", "Kalçayı aynı hizada tutarak yukarı it."]),
  ex("ex-cable-fly", "Cable Fly", "Kablo Fly", "CHEST", ["SHOULDERS"], "ISOLATION", "CABLE", 1, ["shoulder"],
    ["Set the pulleys at chest height and step forward.", "With soft elbows, bring the handles together in an arc.", "Return slowly until you feel a chest stretch."],
    ["Makaraları göğüs hizasına ayarla ve bir adım öne çık.", "Dirsekler hafif bükülü, tutamakları yay çizerek birleştir.", "Göğüste gerilme hissedene kadar yavaşça geri dön."]),
  ex("ex-chest-press", "Machine Chest Press", "Makinede Göğüs Press", "CHEST", ["TRICEPS"], "HORIZONTAL_PUSH", "MACHINE", 1, ["shoulder"],
    ["Adjust the seat so the handles are at mid-chest.", "Press forward until the arms are almost straight.", "Return under control without letting the stack touch."],
    ["Koltuğu tutamaklar göğüs ortasında olacak şekilde ayarla.", "Kollar neredeyse düzleşene kadar öne it.", "Ağırlıklar birbirine değmeden kontrollü geri dön."]),

  // BACK
  ex("ex-row", "Barbell Row", "Barbell Row", "BACK", ["BICEPS"], "HORIZONTAL_PULL", "BARBELL", 2, ["lower_back", "elbow"],
    ["Hinge forward to about 45° with a neutral spine.", "Pull the bar to your lower ribs, elbows back.", "Lower with control without rounding the back."],
    ["Nötr omurga ile yaklaşık 45° öne eğil.", "Dirsekleri geriye çekerek barı alt kaburgalara çek.", "Sırtı yuvarlamadan kontrollü indir."]),
  ex("ex-pullup", "Pull-Up", "Barfiks", "BACK", ["BICEPS", "CORE"], "VERTICAL_PULL", "BODYWEIGHT", 2, ["shoulder", "elbow"],
    ["Hang from the bar with hands just wider than shoulders.", "Pull your chest towards the bar by driving elbows down.", "Lower all the way to a full hang."],
    ["Eller omuzlardan biraz geniş, bara asıl.", "Dirsekleri aşağı çekerek göğsünü bara yaklaştır.", "Tam asılı pozisyona kadar in."]),
  ex("ex-lat", "Lat Pulldown", "Lat Pulldown", "BACK", ["BICEPS"], "VERTICAL_PULL", "CABLE", 1, ["shoulder", "elbow"],
    ["Grip the bar wide and lock your thighs under the pad.", "Pull the bar to your upper chest, elbows down and back.", "Let the bar rise slowly to full stretch."],
    ["Barı geniş tut, uylukları pedin altına sabitle.", "Dirsekleri aşağı-geri çekerek barı üst göğse indir.", "Barı yavaşça tam gerilmeye kadar yukarı bırak."]),
  ex("ex-cable-row", "Seated Cable Row", "Oturarak Kablo Row", "BACK", ["BICEPS"], "HORIZONTAL_PULL", "CABLE", 1, ["elbow"],
    ["Sit tall with a slight knee bend.", "Row the handle to your stomach, squeezing the shoulder blades.", "Reach forward slowly without rounding."],
    ["Dizler hafif bükülü, dik otur.", "Kürek kemiklerini sıkarak tutamağı karnına çek.", "Sırtı yuvarlamadan yavaşça öne uzan."]),
  ex("ex-db-row", "One-Arm Dumbbell Row", "Tek Kol Dumbbell Row", "BACK", ["BICEPS"], "HORIZONTAL_PULL", "DUMBBELL", 1, ["elbow"],
    ["Support one hand and knee on a bench.", "Pull the dumbbell to your hip.", "Lower until the arm is straight."],
    ["Bir el ve bir dizini sehpaya dayayarak destek al.", "Dumbbell'ı kalçana doğru çek.", "Kol düzleşene kadar indir."]),
  ex("ex-deadlift", "Deadlift", "Deadlift", "BACK", ["HAMSTRINGS", "GLUTES", "CORE"], "HINGE", "BARBELL", 3, ["lower_back", "hip"],
    ["Bar over mid-foot, hips back, chest up, flat back.", "Push the floor away and stand up with the bar close to the legs.", "Hinge back down with the same straight back."],
    ["Bar ayak ortasının üstünde, kalça geride, göğüs yukarıda, sırt düz.", "Yeri iterek, bar bacaklara yakın şekilde ayağa kalk.", "Aynı düz sırtla kalçadan eğilerek indir."]),

  // SHOULDERS
  ex("ex-ohp", "Overhead Press", "Barbell Omuz Press", "SHOULDERS", ["TRICEPS", "CORE"], "VERTICAL_PUSH", "BARBELL", 2, ["shoulder", "lower_back"],
    ["Start with the bar on your upper chest, glutes tight.", "Press straight up, moving your head back slightly.", "Finish with the bar over mid-foot and lower slowly."],
    ["Bar üst göğüste, kalça sıkılı başla.", "Başını hafif geri alarak barı dümdüz yukarı it.", "Bar ayak ortasının üstünde bitsin, yavaşça indir."]),
  ex("ex-db-ohp", "Dumbbell Shoulder Press", "Dumbbell Omuz Press", "SHOULDERS", ["TRICEPS"], "VERTICAL_PUSH", "DUMBBELL", 1, ["shoulder"],
    ["Sit upright with dumbbells at ear height.", "Press up until the arms are almost straight.", "Lower back to ear height under control."],
    ["Dumbbell'lar kulak hizasında, dik otur.", "Kollar neredeyse düzleşene kadar yukarı it.", "Kontrollü şekilde kulak hizasına indir."]),
  ex("ex-lateral", "Lateral Raise", "Yana Açış", "SHOULDERS", [], "ISOLATION", "DUMBBELL", 1, ["shoulder"],
    ["Stand with dumbbells at your sides, slight elbow bend.", "Raise the arms out to shoulder height.", "Lower slowly; avoid swinging."],
    ["Dumbbell'lar yanlarda, dirsekler hafif bükülü dur.", "Kolları yana, omuz hizasına kadar kaldır.", "Sallamadan yavaşça indir."]),
  ex("ex-face-pull", "Face Pull", "Face Pull", "SHOULDERS", ["BACK"], "HORIZONTAL_PULL", "CABLE", 1, ["shoulder"],
    ["Set a rope at face height.", "Pull towards your face, hands apart, elbows high.", "Return slowly with the arms long."],
    ["Halat tutamağı yüz hizasına ayarla.", "Elleri ayırarak, dirsekler yukarıda, yüzüne doğru çek.", "Kollar uzun şekilde yavaşça geri dön."]),
  ex("ex-pike", "Pike Push-Up", "Pike Şınav", "SHOULDERS", ["TRICEPS"], "VERTICAL_PUSH", "BODYWEIGHT", 2, ["shoulder", "wrist"],
    ["Make an inverted V with hips high.", "Lower the top of your head towards the floor.", "Push back up to the V position."],
    ["Kalça yukarıda, ters V şekli oluştur.", "Başının tepesini yere doğru indir.", "V pozisyonuna geri it."]),

  // BICEPS
  ex("ex-db-curl", "Dumbbell Curl", "Dumbbell Curl", "BICEPS", [], "ISOLATION", "DUMBBELL", 1, ["elbow"],
    ["Stand tall, elbows by your sides.", "Curl the dumbbells up without moving the elbows.", "Lower all the way down slowly."],
    ["Dik dur, dirsekler yanlarda.", "Dirsekleri oynatmadan dumbbell'ları yukarı kıvır.", "Yavaşça tamamen aşağı indir."]),
  ex("ex-bb-curl", "Barbell Curl", "Barbell Curl", "BICEPS", [], "ISOLATION", "BARBELL", 1, ["elbow", "wrist"],
    ["Hold the bar shoulder-width, palms up.", "Curl up while keeping the torso still.", "Lower under control."],
    ["Barı omuz genişliğinde, avuçlar yukarı tut.", "Gövdeyi sabit tutarak yukarı kıvır.", "Kontrollü indir."]),
  ex("ex-cable-curl", "Cable Curl", "Kablo Curl", "BICEPS", [], "ISOLATION", "CABLE", 1, ["elbow"],
    ["Stand facing a low pulley.", "Curl the handle up to your shoulders.", "Let it down slowly, keeping tension."],
    ["Alçak makaraya dönük dur.", "Tutamağı omuzlarına kadar kıvır.", "Gerilimi koruyarak yavaşça indir."]),
  ex("ex-hammer", "Hammer Curl", "Hammer Curl", "BICEPS", [], "ISOLATION", "DUMBBELL", 1, ["elbow"],
    ["Hold dumbbells with palms facing each other.", "Curl up keeping that neutral grip.", "Lower slowly."],
    ["Avuçlar birbirine bakacak şekilde dumbbell'ları tut.", "Bu tutuşu koruyarak yukarı kıvır.", "Yavaşça indir."]),

  // TRICEPS
  ex("ex-pushdown", "Triceps Pushdown", "Triceps Pushdown", "TRICEPS", [], "ISOLATION", "CABLE", 1, ["elbow"],
    ["Stand at a high pulley, elbows pinned to your sides.", "Push the handle down until the arms are straight.", "Let it rise to about 90° and repeat."],
    ["Yüksek makarada dur, dirsekler yanlara sabit.", "Kollar düzleşene kadar tutamağı aşağı it.", "Yaklaşık 90°'ye kadar yukarı bırak ve tekrarla."]),
  ex("ex-dip", "Bench Dip", "Bench Dip", "TRICEPS", ["CHEST", "SHOULDERS"], "VERTICAL_PUSH", "BODYWEIGHT", 1, ["shoulder", "wrist"],
    ["Hands on a bench behind you, legs out front.", "Bend the elbows to lower your body.", "Press back up until the arms are straight."],
    ["Eller arkandaki sehpada, bacaklar önde.", "Dirsekleri bükerek vücudunu indir.", "Kollar düzleşene kadar geri it."]),
  ex("ex-skull", "Skull Crusher", "Skull Crusher", "TRICEPS", [], "ISOLATION", "BARBELL", 2, ["elbow"],
    ["Lie on a bench holding an EZ bar over your chest.", "Bend only at the elbows to lower the bar to your forehead.", "Extend the arms back up."],
    ["Sehpaya uzan, EZ barı göğsünün üstünde tut.", "Sadece dirsekleri bükerek barı alnına indir.", "Kolları tekrar yukarı aç."]),
  ex("ex-oh-ext", "Overhead Dumbbell Extension", "Baş Üstü Dumbbell Triceps", "TRICEPS", [], "ISOLATION", "DUMBBELL", 1, ["elbow", "shoulder"],
    ["Hold one dumbbell overhead with both hands.", "Lower it behind your head by bending the elbows.", "Extend back up to the top."],
    ["Tek dumbbell'ı iki elle başının üstünde tut.", "Dirsekleri bükerek başının arkasına indir.", "Tekrar yukarı aç."]),

  // QUADS
  ex("ex-squat", "Barbell Back Squat", "Barbell Squat", "QUADS", ["GLUTES", "HAMSTRINGS", "CORE"], "SQUAT", "BARBELL", 2, ["knee", "lower_back"],
    ["Bar on the upper back, feet shoulder-width.", "Sit down between your heels with knees tracking the toes.", "Drive up through the whole foot."],
    ["Bar üst sırtta, ayaklar omuz genişliğinde.", "Dizler ayak uçlarını takip ederek topukların arasına otur.", "Tüm ayakla iterek kalk."]),
  ex("ex-goblet", "Goblet Squat", "Goblet Squat", "QUADS", ["GLUTES", "CORE"], "SQUAT", "DUMBBELL", 1, ["knee"],
    ["Hold a dumbbell at your chest.", "Squat down keeping the chest up.", "Stand up by pushing through mid-foot."],
    ["Bir dumbbell'ı göğsünde tut.", "Göğsü dik tutarak çömel.", "Ayak ortasından iterek kalk."]),
  ex("ex-legpress", "Leg Press", "Leg Press", "QUADS", ["GLUTES"], "SQUAT", "MACHINE", 1, ["knee"],
    ["Feet shoulder-width on the platform.", "Lower until the knees are about 90°.", "Press back up without locking the knees."],
    ["Ayaklar platformda omuz genişliğinde.", "Dizler yaklaşık 90° olana kadar indir.", "Dizleri kilitlemeden geri it."]),
  ex("ex-lunge", "Walking Lunge", "Yürüyen Lunge", "QUADS", ["GLUTES", "HAMSTRINGS"], "LUNGE", "DUMBBELL", 1, ["knee"],
    ["Hold dumbbells and take a long step forward.", "Lower the back knee towards the floor.", "Push through the front foot into the next step."],
    ["Dumbbell'ları tut ve öne uzun bir adım at.", "Arka dizi yere doğru indir.", "Öndeki ayakla iterek bir sonraki adıma geç."]),
  ex("ex-bw-squat", "Bodyweight Squat", "Vücut Ağırlığıyla Squat", "QUADS", ["GLUTES"], "SQUAT", "BODYWEIGHT", 1, ["knee"],
    ["Feet shoulder-width, arms forward.", "Sit down as low as is comfortable.", "Stand up tall."],
    ["Ayaklar omuz genişliğinde, kollar önde.", "Rahat olduğun kadar aşağı otur.", "Dik şekilde kalk."]),
  ex("ex-leg-ext", "Leg Extension", "Leg Extension", "QUADS", [], "ISOLATION", "MACHINE", 1, ["knee"],
    ["Pad on the lower shins, knees in line with the pivot.", "Straighten the legs fully.", "Lower slowly."],
    ["Ped alt kaval kemiğinde, dizler makine ekseninde.", "Bacakları tamamen düzleştir.", "Yavaşça indir."]),

  // HAMSTRINGS
  ex("ex-rdl", "Romanian Deadlift", "Romanian Deadlift", "HAMSTRINGS", ["GLUTES", "BACK"], "HINGE", "BARBELL", 2, ["lower_back"],
    ["Stand with the bar at your hips, soft knees.", "Push the hips back until you feel the hamstrings stretch.", "Drive the hips forward to stand up."],
    ["Bar kalça hizasında, dizler hafif bükülü dur.", "Arka bacakta gerilme hissedene kadar kalçayı geri it.", "Kalçayı öne sürerek kalk."]),
  ex("ex-db-rdl", "Dumbbell Romanian Deadlift", "Dumbbell Romanian Deadlift", "HAMSTRINGS", ["GLUTES"], "HINGE", "DUMBBELL", 1, ["lower_back"],
    ["Hold dumbbells in front of your thighs.", "Hinge at the hips, sliding them down your legs.", "Squeeze the glutes to stand up."],
    ["Dumbbell'ları uyluklarının önünde tut.", "Kalçadan eğilerek bacak boyunca aşağı kaydır.", "Kalçayı sıkarak kalk."]),
  ex("ex-leg-curl", "Seated Leg Curl", "Oturarak Leg Curl", "HAMSTRINGS", [], "ISOLATION", "MACHINE", 1, ["knee"],
    ["Pad just above the heels, thigh pad tight.", "Curl the legs back as far as you can.", "Return slowly."],
    ["Ped topukların hemen üstünde, uyluk pedi sıkı.", "Bacakları olabildiğince geriye kıvır.", "Yavaşça geri dön."]),

  // GLUTES
  ex("ex-hip-thrust", "Barbell Hip Thrust", "Barbell Hip Thrust", "GLUTES", ["HAMSTRINGS"], "HINGE", "BARBELL", 2, ["hip"],
    ["Upper back on a bench, bar over your hips.", "Drive the hips up until your body is flat.", "Lower with control."],
    ["Üst sırt sehpada, bar kalçanın üstünde.", "Vücut düz olana kadar kalçayı yukarı it.", "Kontrollü indir."]),
  ex("ex-glute-bridge", "Glute Bridge", "Glute Bridge", "GLUTES", ["HAMSTRINGS"], "HINGE", "BODYWEIGHT", 1, [],
    ["Lie on your back, knees bent, feet flat.", "Lift the hips by squeezing the glutes.", "Pause at the top, then lower."],
    ["Sırtüstü uzan, dizler bükülü, ayaklar yerde.", "Kalçayı sıkarak yukarı kaldır.", "Tepede bekle, sonra indir."]),
  ex("ex-cable-kick", "Cable Kickback", "Kablo Kickback", "GLUTES", [], "ISOLATION", "CABLE", 1, ["hip"],
    ["Attach an ankle strap to a low pulley.", "Kick the leg straight back, squeezing the glute.", "Return slowly."],
    ["Alçak makaraya ayak bileği bandı tak.", "Kalçayı sıkarak bacağı düz geriye it.", "Yavaşça geri dön."]),

  // CALVES
  ex("ex-calf", "Standing Calf Raise", "Ayakta Kalf Raise", "CALVES", [], "ISOLATION", "MACHINE", 1, ["ankle"],
    ["Balls of the feet on the step, heels hanging.", "Rise as high as possible onto your toes.", "Lower into a deep stretch."],
    ["Ayak ön tarafı basamakta, topuklar boşta.", "Parmak uçlarında olabildiğince yüksel.", "Derin bir gerilmeye kadar indir."]),
  ex("ex-bw-calf", "Single-Leg Calf Raise", "Tek Bacak Kalf Raise", "CALVES", [], "ISOLATION", "BODYWEIGHT", 1, ["ankle"],
    ["Stand on one foot on a step, holding a wall.", "Rise onto your toes.", "Lower slowly below the step."],
    ["Duvara tutunarak basamakta tek ayak üstünde dur.", "Parmak uçlarına yüksel.", "Basamağın altına yavaşça in."]),

  // CORE
  ex("ex-plank", "Plank", "Plank", "CORE", ["SHOULDERS"], "CORE", "BODYWEIGHT", 1, ["shoulder"],
    ["Forearms on the floor, elbows under the shoulders.", "Keep a straight line from head to heels.", "Brace and breathe for the target time."],
    ["Ön kollar yerde, dirsekler omuzların altında.", "Baştan topuğa düz bir çizgi koru.", "Karnı sıkıp hedef süre boyunca nefes al."]),
  ex("ex-cable-crunch", "Cable Crunch", "Kablo Crunch", "CORE", [], "CORE", "CABLE", 1, ["lower_back"],
    ["Kneel under a high pulley holding a rope.", "Crunch down by flexing the spine.", "Return slowly."],
    ["Halatı tutarak yüksek makaranın altında diz çök.", "Omurgayı bükerek aşağı kıvrıl.", "Yavaşça geri dön."]),
  ex("ex-hanging-raise", "Hanging Leg Raise", "Asılı Bacak Kaldırma", "CORE", [], "CORE", "BODYWEIGHT", 3, ["shoulder"],
    ["Hang from a bar with straight arms.", "Raise the legs to hip height or higher.", "Lower without swinging."],
    ["Kollar düz, bara asıl.", "Bacakları kalça hizasına veya daha yukarı kaldır.", "Sallanmadan indir."]),
  ex("ex-dead-bug", "Dead Bug", "Dead Bug", "CORE", [], "CORE", "BODYWEIGHT", 1, [],
    ["Lie on your back, arms up, knees at 90°.", "Lower the opposite arm and leg slowly.", "Return and switch sides."],
    ["Sırtüstü uzan, kollar yukarıda, dizler 90°.", "Zıt kol ve bacağı yavaşça indir.", "Geri dön ve taraf değiştir."]),
];

// Exercises loaded from GET /api/exercises (UUID ids) are registered here, so charts that only
// have an exerciseId (muscle balance, strength trend) can still find the muscle and the name.
const loaded = new Map<string, Exercise>();
export function registerExercises(list: Exercise[]) {
  for (const e of list) loaded.set(e.id, e);
}
export const byId = (id: string) => loaded.get(id) ?? CATALOG.find((e) => e.id === id);
