import { PRICE_GROUP_NAMES } from "./content.js";

/**
 * What `/ceni/` calls an item where the official name is written for a
 * statistician: «Водоснабдяване чрез мрежови системи» is the water bill.
 *
 * **A name here covers exactly what the official one does.** It may name an
 * item's commonest members, and then says «и други» for the rest; it never
 * drops a part a reader would miss or adds one. What an «other» row holds is
 * out of the classification's notes, which `docs/sources/eurostat.md`
 * §"ECOICOP ver.2 in Bulgarian" links. A row not listed keeps its
 * official name, and a listed one keeps it too, in the opened row and in the
 * file, because shortening a publisher's name is a change they ask us to
 * state (`docs/legal.md` §"The ECOICOP names").
 *
 * Its own module rather than a table in `content.js`: every page loads that
 * one, and these names are read on this page only.
 */
export const PRICE_NAMES = Object.freeze({
  // Each division as the menu and the calculator call it.
  ...PRICE_GROUP_NAMES,
  CP011: { bg: "Храна", en: "Food" },
  CP0111: {
    bg: "Хляб, брашно, макарони и други храни от зърно",
    en: "Bread, flour, pasta and other grain foods",
  },
  CP01111: { bg: "Ориз и други зърна", en: "Rice and other grains" },
  CP01113: { bg: "Хляб и печива", en: "Bread and baked goods" },
  CP011139: {
    bg: "Бисквити, кроасани, торти и други печива",
    en: "Biscuits, croissants, cakes and other baked goods",
  },
  CP01115: { bg: "Макарони, юфка, кускус и подобни", en: "Pasta, noodles, couscous and the like" },
  CP01119: { bg: "Други храни от зърно", en: "Other grain foods" },
  CP0112: { bg: "Месо и месни продукти", en: "Meat and meat products" },
  CP01122: { bg: "Прясно и замразено месо", en: "Fresh and frozen meat" },
  CP011221: { bg: "Говеждо и телешко, прясно или замразено", en: "Beef and veal, fresh or frozen" },
  CP011222: { bg: "Свинско, прясно или замразено", en: "Pork, fresh or frozen" },
  CP011223: {
    bg: "Агнешко, овче и козе, прясно или замразено",
    en: "Lamb, mutton and goat, fresh or frozen",
  },
  CP011224: {
    bg: "Пилешко и друго птиче месо, прясно или замразено",
    en: "Chicken and other poultry, fresh or frozen",
  },
  CP01123: { bg: "Сушено, осолено и пушено месо", en: "Dried, salted and smoked meat" },
  CP01124: { bg: "Дроб, шкембе и други карантии", en: "Liver, tripe and other offal" },
  CP01125: { bg: "Колбаси и други месни продукти", en: "Sausages and other meat products" },
  CP01131: { bg: "Прясна и замразена риба", en: "Fresh and frozen fish" },
  CP0114: { bg: "Мляко, млечни продукти и яйца", en: "Milk, dairy products and eggs" },
  CP01141: { bg: "Прясно мляко, пълномаслено или сурово", en: "Whole or raw milk" },
  CP01142: { bg: "Прясно мляко, обезмаслено", en: "Skimmed milk" },
  CP01146: { bg: "Кисело мляко и подобни", en: "Yoghurt and the like" },
  CP01151: {
    bg: "Олио, зехтин и други растителни масла",
    en: "Sunflower, olive and other vegetable oils",
  },
  CP01152: { bg: "Краве масло и други млечни мазнини", en: "Butter and other milk fats" },
  CP01153: { bg: "Маргарин и подобни", en: "Margarine and the like" },
  CP0116: { bg: "Плодове и ядки", en: "Fruit and nuts" },
  CP01161: {
    bg: "Банани, смокини, фурми и други тропически плодове",
    en: "Bananas, figs, dates and other tropical fruit",
  },
  CP01162: {
    bg: "Портокали, лимони и други цитруси",
    en: "Oranges, lemons and other citrus fruit",
  },
  CP01163: {
    bg: "Ябълки, круши, праскови, череши и подобни",
    en: "Apples, pears, peaches, cherries and the like",
  },
  CP01164: {
    bg: "Ягоди, малини и подобни",
    en: "Strawberries, raspberries and other berries",
  },
  CP01165: {
    bg: "Грозде, дини, пъпеши, киви и други плодове",
    en: "Grapes, melons, kiwis and other fruit",
  },
  CP01168: { bg: "Ядки", en: "Nuts" },
  CP01169: {
    bg: "Плодове и ядки, смлени или в други продукти",
    en: "Fruit and nuts, ground or in other products",
  },
  CP0117: {
    bg: "Зеленчуци, картофи, боб и други варива",
    en: "Vegetables, potatoes, beans and other pulses",
  },
  CP01171: {
    bg: "Зеле, марули, спанак и други листни зеленчуци",
    en: "Cabbage, lettuce, spinach and other leafy vegetables",
  },
  CP01172: {
    bg: "Домати, краставици, чушки и подобни",
    en: "Tomatoes, cucumbers, peppers and the like",
  },
  CP01173: { bg: "Зелен фасул, пресен грах и подобни", en: "Green beans, fresh peas and the like" },
  CP01174: {
    bg: "Лук, моркови, чесън, гъби и други зеленчуци",
    en: "Onions, carrots, garlic, mushrooms and other vegetables",
  },
  CP01176: { bg: "Боб, леща и други варива", en: "Beans, lentils and other pulses" },
  CP01178: { bg: "Замразени зеленчуци и картофи", en: "Frozen vegetables and potatoes" },
  CP01179: {
    bg: "Зеленчуци и варива, смлени или в други продукти",
    en: "Vegetables and pulses, ground or in other products",
  },
  CP0118: { bg: "Захар, сладки неща и десерти", en: "Sugar, sweets and desserts" },
  CP01181: { bg: "Захар", en: "Sugar" },
  CP01183: {
    bg: "Сладко, мармалад, плодови пюрета и мед",
    en: "Jam, marmalade, fruit purées and honey",
  },
  CP01185: { bg: "Шоколад и какао", en: "Chocolate and cocoa" },
  CP01186: { bg: "Сладолед, сорбета и лед", en: "Ice cream, sorbet and ice" },
  CP01189: { bg: "Бонбони и други сладки изделия", en: "Sweets and other desserts" },
  CP0119: { bg: "Готова и друга храна", en: "Ready-made and other food" },
  CP01193: { bg: "Сол, сосове и други добавки за вкус", en: "Salt, condiments and sauces" },
  CP01199: {
    bg: "Мая, бульони, хранителни добавки и други",
    en: "Yeast, stock cubes, food supplements and the like",
  },
  CP012: { bg: "Безалкохолни напитки", en: "Non-alcoholic drinks" },
  CP01220: { bg: "Кафе и заместители на кафе", en: "Coffee and substitutes" },
  CP01230: { bg: "Чай и билки за чай", en: "Tea and herbs for tea" },
  CP01250: { bg: "Бутилирана вода", en: "Bottled water" },
  CP01290: { bg: "Други безалкохолни напитки", en: "Other non-alcoholic drinks" },
  CP02110: { bg: "Ракия, водка и други твърди напитки", en: "Rakia, vodka and other spirits" },
  CP02121: { bg: "Вино от грозде", en: "Wine" },
  CP02200: { bg: "Варене на ракия и подобни услуги", en: "Distilling rakia and similar services" },
  CP03121: { bg: "Дрехи за мъже и момчета", en: "Clothes for men and boys" },
  CP03122: { bg: "Дрехи за жени и момичета", en: "Clothes for women and girls" },
  CP03123: { bg: "Дрехи за бебета до 2 години", en: "Clothes for babies under 2" },
  CP032: { bg: "Обувки и ремонтът им", en: "Shoes and their repair" },
  CP0321: { bg: "Обувки", en: "Shoes" },
  CP041: { bg: "Наем на жилища", en: "Rents" },
  CP04110: {
    bg: "Наем на жилището, в което живееш",
    en: "Rent on the home you live in",
  },
  CP04122: { bg: "Наем на гараж и други наеми", en: "Garage rent and other rents" },
  CP043: { bg: "Поддръжка, ремонт и сигурност на дома", en: "Repairs and security for the home" },
  CP0431: {
    bg: "Материали за ремонт и сигурност на дома",
    en: "Materials for repairs and security at home",
  },
  CP04311: { bg: "Материали за поддръжка и ремонт на дома", en: "Materials for home repairs" },
  CP04320: {
    bg: "Майстори: поддръжка, ремонт и сигурност на дома",
    en: "Tradespeople: upkeep, repairs and security at home",
  },
  CP044: {
    bg: "Вода, сметосъбиране, канал и такса за входа",
    en: "Water, refuse, sewerage and shared upkeep",
  },
  CP04411: { bg: "Вода от водопровода", en: "Mains water" },
  CP04420: { bg: "Сметосъбиране", en: "Refuse collection" },
  CP04431: { bg: "Канализация", en: "Sewerage" },
  CP04441: { bg: "Такси за поддръжка на входа", en: "Upkeep charges in a shared building" },
  CP045: {
    bg: "Ток, газ, парно, дърва и въглища",
    en: "Electricity, gas, district heating, wood and coal",
  },
  CP04510: { bg: "Ток", en: "Electricity" },
  CP0452: { bg: "Газ", en: "Gas" },
  CP04521: { bg: "Природен газ по тръби", en: "Piped natural gas" },
  CP04522: {
    bg: "Пропан-бутан и други втечнени газове за дома",
    en: "Propane, butane and other liquefied gas for the home",
  },
  CP0454: { bg: "Дърва, пелети и въглища", en: "Firewood, pellets and coal" },
  CP04541: { bg: "Въглища, торф и брикети от тях", en: "Coal, peat and their briquettes" },
  CP04542: { bg: "Дърва за горене, пелети и брикети", en: "Firewood, pellets and briquettes" },
  CP04550: {
    bg: "Парно и друга енергия за отопление и охлаждане",
    en: "District heating and other energy for heating and cooling",
  },
  CP051: { bg: "Мебели, килими и ремонтът им", en: "Furniture, carpets and their repair" },
  CP0511: {
    bg: "Мебели, килими и предмети за обзавеждане",
    en: "Furniture, carpets and furnishings",
  },
  CP05113: { bg: "Лампи и осветление", en: "Lamps and lighting" },
  CP05212: { bg: "Спално бельо и завивки", en: "Bed linen and bedding" },
  CP05213: {
    bg: "Покривки, хавлии и кухненски кърпи",
    en: "Tablecloths, towels and kitchen linen",
  },
  CP0531: { bg: "Големи домакински уреди", en: "Large household appliances" },
  CP05311: {
    bg: "Хладилници, печки и други големи кухненски уреди",
    en: "Fridges, cookers and other large kitchen appliances",
  },
  CP05312: {
    bg: "Перални, сушилни и други големи уреди за пране",
    en: "Washing machines, dryers and other large laundry appliances",
  },
  CP05313: { bg: "Климатици и уреди за отопление", en: "Air conditioners and heaters" },
  CP05314: {
    bg: "Прахосмукачки и други уреди за чистене",
    en: "Vacuum cleaners and other cleaning machines",
  },
  CP05321: { bg: "Малки уреди за готвене", en: "Small cooking appliances" },
  CP05322: {
    bg: "Кафемашини и други малки уреди за напитки",
    en: "Coffee machines and other small drinks appliances",
  },
  CP05401: {
    bg: "Чаши, чинии и други съдове от стъкло, керамика и порцелан",
    en: "Glasses, plates and other glass, ceramic and china ware",
  },
  CP0552: {
    bg: "Ръчни инструменти и дребни принадлежности",
    en: "Hand tools and small accessories",
  },
  CP05510: { bg: "Инструменти и машини с мотор", en: "Power tools and equipment" },
  CP05521: { bg: "Ръчни инструменти", en: "Hand tools" },
  CP05522: {
    bg: "Крушки, батерии, корнизи и други дреболии за дома",
    en: "Bulbs, batteries, curtain rails and other small items",
  },
  CP05530: { bg: "Ремонт и наем на инструменти и машини", en: "Repair and hire of tools" },
  CP056: {
    bg: "Препарати и услуги за чистене и поддръжка на дома",
    en: "Cleaning products and services for the home",
  },
  CP0561: {
    bg: "Препарати, фолио, торби за боклук и други консумативи",
    en: "Cleaning products, foil, bin bags and other supplies",
  },
  CP05611: {
    bg: "Препарати за чистене и поддръжка на дома",
    en: "Cleaning and maintenance products",
  },
  CP05619: {
    bg: "Фолио, торби за боклук, свещи и други консумативи",
    en: "Foil, bin bags, candles and other supplies",
  },
  CP05629: {
    bg: "Пране на килими, дезинфекция и други услуги за дома",
    en: "Carpet cleaning, pest control and other home services",
  },
  CP06111: { bg: "Лекарства и ваксини", en: "Medicines and vaccines" },
  CP06112: {
    bg: "Билкови лекарства и хомеопатия",
    en: "Herbal medicines and homeopathy",
  },
  CP06131: {
    bg: "Очила, лещи и други помощни средства за зрението",
    en: "Glasses, contact lenses and other vision aids",
  },
  CP06140: {
    bg: "Ремонт и наем на медицински и помощни средства",
    en: "Repair and hire of medical and assistive products",
  },
  CP062: { bg: "Лекари и зъболекари извън болница", en: "Doctors and dentists outside hospital" },
  CP0622: { bg: "Зъболекар", en: "Dentist" },
  CP06229: { bg: "Лечение при зъболекар", en: "Dental treatment" },
  CP0623: { bg: "Друго лечение извън болница", en: "Other care outside hospital" },
  CP06231: {
    bg: "Лекарски прегледи и рехабилитация извън болница",
    en: "Doctors and rehabilitation outside hospital",
  },
  CP06310: {
    bg: "Лечение и рехабилитация в болница",
    en: "Treatment and rehabilitation in hospital",
  },
  CP064: { bg: "Други здравни услуги", en: "Other health services" },
  CP06410: { bg: "Скенер, рентген и лаборатория", en: "Scans, X-rays and laboratory tests" },
  CP071: { bg: "Покупка на коли и велосипеди", en: "Buying cars and bicycles" },
  CP0711: { bg: "Покупка на коли", en: "Buying a car" },
  CP07111: { bg: "Нови коли", en: "New cars" },
  CP07112: { bg: "Коли втора употреба", en: "Second-hand cars" },
  CP072: {
    bg: "Гориво, ремонт и други разходи за кола, мотор или колело",
    en: "Fuel, repairs and other costs of a car, motorbike or bicycle",
  },
  CP0721: {
    bg: "Части и принадлежности за кола, мотор или колело",
    en: "Parts and accessories for a car, motorbike or bicycle",
  },
  CP07212: {
    bg: "Части за кола, мотор или колело",
    en: "Parts for a car, motorbike or bicycle",
  },
  CP07213: {
    bg: "Принадлежности за кола, мотор или колело",
    en: "Accessories for a car, motorbike or bicycle",
  },
  CP0722: { bg: "Горива и масла за кола и мотор", en: "Fuels and oils for a car or motorbike" },
  CP07221: { bg: "Дизел", en: "Diesel" },
  CP07223: { bg: "Газ и други горива за кола", en: "Autogas and other motor fuels" },
  CP07224: { bg: "Масла за двигател и смазки", en: "Engine oil and lubricants" },
  CP07230: {
    bg: "Сервиз и ремонт на кола, мотор или колело",
    en: "Servicing and repairs of a car, motorbike or bicycle",
  },
  CP0724: {
    bg: "Паркиране, винетки, шофьорски курс и технически преглед",
    en: "Parking, tolls, driving lessons and roadworthiness tests",
  },
  CP07241: { bg: "Паркиране", en: "Parking" },
  CP07242: { bg: "Винетки и други пътни такси", en: "Vignettes and other tolls" },
  CP07243: {
    bg: "Шофьорски курс, книжка и технически преглед",
    en: "Driving lessons, licences and roadworthiness tests",
  },
  CP073: {
    bg: "Влак, градски транспорт, автобус, такси и самолет",
    en: "Train, city transport, bus, taxi and plane",
  },
  CP0731: { bg: "Влак, метро и трамвай", en: "Train, metro and tram" },
  CP07311: { bg: "Пътуване с влак", en: "Travel by train" },
  CP07312: { bg: "Пътуване с метро и трамвай", en: "Travel by metro and tram" },
  CP0732: { bg: "Автобус и такси", en: "Bus and taxi" },
  CP07321: { bg: "Пътуване с автобус", en: "Travel by bus" },
  CP07322: { bg: "Такси и кола под наем с шофьор", en: "Taxi and hired car with a driver" },
  CP0733: { bg: "Самолетни билети", en: "Plane tickets" },
  CP07331: { bg: "Самолетни билети в страната", en: "Plane tickets, domestic" },
  CP07332: { bg: "Самолетни билети за чужбина", en: "Plane tickets, international" },
  CP074: { bg: "Куриери, поща и доставки", en: "Couriers, post and deliveries" },
  CP0741: { bg: "Поща и куриери", en: "Post and couriers" },
  CP07411: { bg: "Изпращане на писма", en: "Sending letters" },
  CP07412: { bg: "Куриери и колети", en: "Couriers and parcels" },
  CP081: {
    bg: "Телефони, компютри, телевизори и друга техника",
    en: "Phones, computers, TVs and other devices",
  },
  CP08120: { bg: "Мобилни телефони", en: "Mobile phones" },
  CP0813: {
    bg: "Компютри, устройства към тях и консумативи",
    en: "Computers, their peripherals and supplies",
  },
  CP08132: {
    bg: "Устройства към компютъра и консумативи за тях",
    en: "Computer peripherals and their supplies",
  },
  CP08140: {
    bg: "Телевизори, тонколони и друга техника за звук и образ",
    en: "TVs, speakers and other sound and picture equipment",
  },
  CP08150: { bg: "Празни носители, като флашки", en: "Blank media, such as memory sticks" },
  CP0819: { bg: "Друга техника и принадлежности", en: "Other devices and accessories" },
  CP08191: {
    bg: "Други компютърни и телефонни устройства",
    en: "Other computer and phone devices",
  },
  CP08192: {
    bg: "Други принадлежности за компютри и телефони",
    en: "Other accessories for computers and phones",
  },
  CP083: {
    bg: "Телефон, интернет, ТВ и други услуги",
    en: "Phone, internet, TV and other services",
  },
  CP08310: { bg: "Домашен телефон", en: "Landline phone" },
  CP08320: { bg: "Мобилни услуги", en: "Mobile phone services" },
  CP08330: { bg: "Интернет и съхранение онлайн", en: "Internet and online storage" },
  CP08340: { bg: "Пакети с интернет, телевизия и телефон", en: "Internet, TV and phone bundles" },
  CP08350: {
    bg: "Ремонт и наем на компютри, телефони и друга техника",
    en: "Repair and hire of computers, phones and other devices",
  },
  CP0839: {
    bg: "Телевизия, стрийминг и други онлайн услуги",
    en: "TV, streaming and other online services",
  },
  CP08392: {
    bg: "Кабелна и сателитна ТВ, стрийминг и филми под наем",
    en: "Cable and satellite TV, streaming and film rental",
  },
  CP0911: {
    bg: "Фотоапарати, камери, бинокли и подобни",
    en: "Cameras, binoculars and the like",
  },
  CP092: { bg: "Играчки, игри и спортна екипировка", en: "Toys, games and sports equipment" },
  CP09211: { bg: "Видеоигри и конзоли", en: "Video games and consoles" },
  CP09221: { bg: "Спортни уреди и екипировка", en: "Sports equipment" },
  CP093: {
    bg: "Градина, цветя и домашни любимци",
    en: "Garden, flowers and pets",
  },
  CP09322: {
    bg: "Храна и други продукти за домашни животни",
    en: "Food and other products for pets",
  },
  CP094: { bg: "Спорт, развлечения, ветеринар и хазарт", en: "Sport, leisure, vets and gambling" },
  CP09450: {
    bg: "Ветеринар и други услуги за домашни любимци",
    en: "Vets and other services for pets",
  },
  CP09461: {
    bg: "Увеселителни паркове, аквапаркове, дискотеки и подобни",
    en: "Amusement parks, water parks, nightclubs and the like",
  },
  CP09462: {
    bg: "Фитнес, басейн и други спортни услуги",
    en: "Gyms, pools and other sports services",
  },
  CP09470: {
    bg: "Лотарии, тото, казина и други хазартни игри",
    en: "Lotteries, casinos and other games of chance",
  },
  CP096: {
    bg: "Кино, театър, концерти и фотограф",
    en: "Cinema, theatre, concerts and photographers",
  },
  CP09610: { bg: "Билети за кино, театър и концерти", en: "Cinema, theatre and concert tickets" },
  CP09711: { bg: "Учебници и учебни помагала", en: "Textbooks and educational books" },
  CP09800: { bg: "Организирани почивки и екскурзии с обща цена", en: "Package holidays" },
  CP10200: { bg: "Училище от 5. до 12. клас", en: "School, grades 5 to 12" },
  CP10400: { bg: "Университет и колеж", en: "University and college" },
  CP10509: { bg: "Курсове и друго обучение", en: "Courses and other training" },
  CP111: { bg: "Хранене навън", en: "Eating out" },
  CP1111: { bg: "Ресторанти, кафенета и подобни", en: "Restaurants, cafés and the like" },
  CP11111: { bg: "Заведения със сервитьор", en: "Restaurants and cafés with table service" },
  CP11112: {
    bg: "Заведения за бързо хранене и на самообслужване",
    en: "Fast food and counter-service places",
  },
  CP1112: { bg: "Столове за хранене", en: "Canteens" },
  CP11121: {
    bg: "Столове в училища, детски градини и университети",
    en: "School, kindergarten and university canteens",
  },
  CP11129: { bg: "Други столове за хранене", en: "Other canteens" },
  CP1120: { bg: "Хотели и други места за нощувка", en: "Hotels and other places to stay" },
  CP11201: { bg: "Хотели, мотели, пансиони и подобни", en: "Hotels, motels, inns and the like" },
  CP11202: {
    bg: "Ваканционни селища, къмпинги, хостели и подобни",
    en: "Holiday centres, campsites, hostels and the like",
  },
  CP121: { bg: "Застраховки", en: "Insurance" },
  CP12130: { bg: "Застраховка на дома", en: "Home insurance" },
  CP12141: {
    bg: "Застраховки за кола и друг личен транспорт",
    en: "Insurance for a car or other personal transport",
  },
  CP12220: { bg: "Банкови такси", en: "Bank charges" },
  CP13111: { bg: "Сешоари, самобръсначки и подобни", en: "Hairdryers, shavers and the like" },
  CP13120: {
    bg: "Козметика, хигиенни продукти и пособия",
    en: "Cosmetics, toiletries and other personal care items",
  },
  CP1313: { bg: "Фризьорски и козметични салони", en: "Hairdressers and beauty salons" },
  CP13132: { bg: "Маникюр, козметик и подобни", en: "Manicures, facials and the like" },
  CP132: {
    bg: "Бижута, часовници, чанти и други лични вещи",
    en: "Jewellery, watches, bags and other personal effects",
  },
  CP1329: {
    bg: "Лични вещи без бижута и часовници",
    en: "Personal effects other than jewellery and watches",
  },
  CP13291: {
    bg: "Чанти, бебешки артикули и други лични вещи",
    en: "Bags, baby articles and other personal effects",
  },
  CP1330: { bg: "Социални грижи", en: "Social care" },
  CP13303: {
    bg: "Домашни грижи за възрастни хора и хора с увреждания",
    en: "Home care for elderly and disabled people",
  },
  CP1390: { bg: "Правни, погребални и други услуги", en: "Legal, funeral and other services" },
  CP13909: {
    bg: "Адвокати, документи, погребения и други услуги",
    en: "Lawyers, official documents, funerals and other services",
  },
  // The six parts Eurostat split the whole basket into, two at a time.
  NRG: { bg: "Енергия: ток, парно, горива", en: "Energy: electricity, heating, fuels" },
  AP: {
    bg: "Цени, които държавата определя или на които влияе",
    en: "Prices the state sets or influences",
  },
  TOT_X_AP: { bg: "Всички други цени", en: "All other prices" },
});
