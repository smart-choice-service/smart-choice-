export interface AreaOption {
  name: string;
  lat: number;
  lng: number;
}

export interface CityOption {
  name: string;
  lat: number;
  lng: number;
  areas: AreaOption[];
}

const COUNTRY_CITIES_MAP: Record<string, CityOption[]> = {
  PK: [
    {
      name: 'Karachi',
      lat: 24.8607,
      lng: 67.0011,
      areas: [
        { name: 'Clifton', lat: 24.8138, lng: 67.0299 },
        { name: 'DHA Karachi', lat: 24.8048, lng: 67.0642 },
        { name: 'Gulshan-e-Iqbal', lat: 24.9204, lng: 67.0882 },
        { name: 'Saddar Karachi', lat: 24.8609, lng: 67.0261 },
        { name: 'PECHS', lat: 24.8719, lng: 67.0596 },
        { name: 'North Nazimabad', lat: 24.9372, lng: 67.0422 },
        { name: 'Bahria Town Karachi', lat: 25.0067, lng: 67.3347 },
        { name: 'Korangi', lat: 24.8351, lng: 67.1319 },
      ],
    },
    {
      name: 'Lahore',
      lat: 31.5204,
      lng: 74.3587,
      areas: [
        { name: 'DHA Lahore', lat: 31.4718, lng: 74.4085 },
        { name: 'Gulberg', lat: 31.5102, lng: 74.3441 },
        { name: 'Model Town', lat: 31.4836, lng: 74.3257 },
        { name: 'Johar Town', lat: 31.4697, lng: 74.2728 },
        { name: 'Bahria Town Lahore', lat: 31.3679, lng: 74.1803 },
        { name: 'Lahore Cantt', lat: 31.5194, lng: 74.3821 },
        { name: 'Allama Iqbal Town', lat: 31.5125, lng: 74.2845 },
      ],
    },
    {
      name: 'Islamabad',
      lat: 33.6844,
      lng: 73.0479,
      areas: [
        { name: 'F-6 Markaz', lat: 33.7294, lng: 73.0757 },
        { name: 'F-7 Markaz (Jinnah Super)', lat: 33.7215, lng: 73.0561 },
        { name: 'F-10 Markaz', lat: 33.6941, lng: 73.0114 },
        { name: 'G-9 Markaz', lat: 33.6889, lng: 73.0332 },
        { name: 'Blue Area', lat: 33.7077, lng: 73.0501 },
        { name: 'DHA Islamabad', lat: 33.5356, lng: 73.1536 },
        { name: 'Bahria Enclave', lat: 33.6949, lng: 73.2261 },
      ],
    },
    {
      name: 'Rawalpindi',
      lat: 33.5651,
      lng: 73.0169,
      areas: [
        { name: 'Saddar Rawalpindi', lat: 33.5973, lng: 73.0519 },
        { name: 'Bahria Town Rawalpindi', lat: 33.5223, lng: 73.1004 },
        { name: 'Chaklala Scheme III', lat: 33.5831, lng: 73.0842 },
        { name: 'Satellite Town', lat: 33.6352, lng: 73.0686 },
        { name: 'Peshawar Road', lat: 33.6095, lng: 72.9998 },
      ],
    },
    {
      name: 'Faisalabad',
      lat: 31.4504,
      lng: 73.135,
      areas: [
        { name: 'D Ground', lat: 31.4095, lng: 73.1066 },
        { name: 'Peoples Colony', lat: 31.4111, lng: 73.1128 },
        { name: 'Madina Town', lat: 31.4257, lng: 73.1202 },
        { name: 'Canal Road', lat: 31.4381, lng: 73.1369 },
      ],
    },
    {
      name: 'Multan',
      lat: 30.1575,
      lng: 71.5249,
      areas: [
        { name: 'Model Town Multan', lat: 30.1972, lng: 71.4712 },
        { name: 'Gulgasht Colony', lat: 30.2225, lng: 71.4727 },
        { name: 'Multan Cantt', lat: 30.1815, lng: 71.4375 },
        { name: 'DHA Multan', lat: 30.2588, lng: 71.5517 },
      ],
    },
    {
      name: 'Hyderabad',
      lat: 25.396,
      lng: 68.3578,
      areas: [
        { name: 'Latifabad', lat: 25.3679, lng: 68.3489 },
        { name: 'Qasimabad', lat: 25.3917, lng: 68.3292 },
        { name: 'Saddar Hyderabad', lat: 25.3948, lng: 68.3682 },
      ],
    },
    {
      name: 'Peshawar',
      lat: 34.0151,
      lng: 71.5249,
      areas: [
        { name: 'Hayatabad', lat: 33.9913, lng: 71.4488 },
        { name: 'University Town', lat: 34.0014, lng: 71.4979 },
        { name: 'Saddar Peshawar', lat: 34.0061, lng: 71.5432 },
      ],
    },
    {
      name: 'Quetta',
      lat: 30.1798,
      lng: 66.975,
      areas: [
        { name: 'Jinnah Road', lat: 30.1832, lng: 66.9987 },
        { name: 'Satellite Town Quetta', lat: 30.1614, lng: 67.0221 },
        { name: 'Cantt Quetta', lat: 30.2094, lng: 67.0154 },
      ],
    },
  ],
  AE: [
    {
      name: 'Dubai',
      lat: 25.2048,
      lng: 55.2708,
      areas: [
        { name: 'Downtown Dubai', lat: 25.1972, lng: 55.2744 },
        { name: 'Dubai Marina', lat: 25.0805, lng: 55.1403 },
        { name: 'Deira', lat: 25.2712, lng: 55.3292 },
        { name: 'Jumeirah', lat: 25.2084, lng: 55.2471 },
        { name: 'Business Bay', lat: 25.1851, lng: 55.2654 },
        { name: 'Al Barsha', lat: 25.1128, lng: 55.2006 },
        { name: 'Bur Dubai', lat: 25.2529, lng: 55.2974 },
        { name: 'JLT (Jumeirah Lakes Towers)', lat: 25.0695, lng: 55.1419 },
        { name: 'Karama', lat: 25.2422, lng: 55.3026 },
      ],
    },
    {
      name: 'Abu Dhabi',
      lat: 24.4539,
      lng: 54.3773,
      areas: [
        { name: 'Al Khalidiyah', lat: 24.4672, lng: 54.3491 },
        { name: 'Corniche Area', lat: 24.4822, lng: 54.3551 },
        { name: 'Al Reem Island', lat: 24.4963, lng: 54.4052 },
        { name: 'Khalifa City', lat: 24.4235, lng: 54.5761 },
        { name: 'Mussafah', lat: 24.3667, lng: 54.4856 },
        { name: 'Yas Island', lat: 24.4888, lng: 54.6027 },
      ],
    },
    {
      name: 'Sharjah',
      lat: 25.3463,
      lng: 55.4209,
      areas: [
        { name: 'Al Majaz', lat: 25.3291, lng: 55.3886 },
        { name: 'Al Nahda Sharjah', lat: 25.3054, lng: 55.3765 },
        { name: 'Al Khan', lat: 25.3249, lng: 55.3674 },
        { name: 'Muwaileh', lat: 25.3099, lng: 55.4593 },
        { name: 'Al Qasimia', lat: 25.3452, lng: 55.3976 },
      ],
    },
    {
      name: 'Ajman',
      lat: 25.4052,
      lng: 55.5136,
      areas: [
        { name: 'Al Nuaimiya', lat: 25.3995, lng: 55.4487 },
        { name: 'Al Rashidiya', lat: 25.3971, lng: 55.4449 },
        { name: 'Al Jurf', lat: 25.4241, lng: 55.5174 },
        { name: 'Ajman Corniche', lat: 25.4173, lng: 55.4328 },
      ],
    },
    {
      name: 'Ras Al Khaimah',
      lat: 25.8007,
      lng: 55.9762,
      areas: [
        { name: 'Al Nakheel RAK', lat: 25.7924, lng: 55.9631 },
        { name: 'Al Hamra Village', lat: 25.6967, lng: 55.7867 },
        { name: 'Khuzam', lat: 25.7581, lng: 55.9653 },
      ],
    },
    {
      name: 'Fujairah',
      lat: 25.1288,
      lng: 56.3265,
      areas: [
        { name: 'Fujairah City Center', lat: 25.1288, lng: 56.3265 },
        { name: 'Al Faseel', lat: 25.1462, lng: 56.3424 },
      ],
    },
    {
      name: 'Umm Al Quwain',
      lat: 25.5647,
      lng: 55.5552,
      areas: [
        { name: 'Al Salamah', lat: 25.5249, lng: 55.5681 },
        { name: 'Old Town UAQ', lat: 25.5812, lng: 55.5644 },
      ],
    },
  ],
  AF: [
    {
      name: 'Kabul',
      lat: 34.5553,
      lng: 69.2075,
      areas: [
        { name: 'Shahr-e-Naw', lat: 34.5341, lng: 69.1725 },
        { name: 'Wazir Akbar Khan', lat: 34.5364, lng: 69.1856 },
        { name: 'Karte Char', lat: 34.5132, lng: 69.1381 },
        { name: 'Karte Se', lat: 34.5021, lng: 69.1462 },
        { name: 'Khair Khana', lat: 34.5819, lng: 69.1394 },
        { name: 'Dashte Barchi', lat: 34.4995, lng: 69.0837 },
        { name: 'Macroryan', lat: 34.5284, lng: 69.2031 },
      ],
    },
    {
      name: 'Herat',
      lat: 34.3529,
      lng: 62.204,
      areas: [
        { name: 'Shahr-e-Naw Herat', lat: 34.3489, lng: 62.2015 },
        { name: 'Jabraiel', lat: 34.3712, lng: 62.1422 },
        { name: 'Injeel', lat: 34.3318, lng: 62.2261 },
        { name: 'Guzara', lat: 34.2121, lng: 62.2165 },
      ],
    },
    {
      name: 'Kandahar',
      lat: 31.6289,
      lng: 65.7372,
      areas: [
        { name: 'Aino Mina', lat: 31.6524, lng: 65.7921 },
        { name: 'Shahr-e-Naw Kandahar', lat: 31.6184, lng: 65.7124 },
        { name: 'Mirwais Mina', lat: 31.6085, lng: 65.6612 },
        { name: 'Dand', lat: 31.5649, lng: 65.7014 },
      ],
    },
    {
      name: 'Mazar-i-Sharif',
      lat: 36.709,
      lng: 67.1109,
      areas: [
        { name: 'Shahr-e-Naw Mazar', lat: 36.7072, lng: 67.1112 },
        { name: 'Karte Solh', lat: 36.6951, lng: 67.1318 },
        { name: 'Balkh Gate', lat: 36.7152, lng: 67.0875 },
      ],
    },
    {
      name: 'Jalalabad',
      lat: 34.4303,
      lng: 70.4534,
      areas: [
        { name: 'Jalalabad City Center', lat: 34.4265, lng: 70.4515 },
        { name: 'Behsood', lat: 34.4488, lng: 70.4641 },
        { name: 'Farm Ada', lat: 34.4021, lng: 70.4711 },
      ],
    },
  ],
  SA: [
    {
      name: 'Riyadh',
      lat: 24.7136,
      lng: 46.6753,
      areas: [
        { name: 'Al Olaya', lat: 24.6993, lng: 46.6837 },
        { name: 'Al Malaz', lat: 24.6641, lng: 46.7367 },
        { name: 'Al Murabba', lat: 24.6512, lng: 46.7104 },
        { name: 'Al Nakheel', lat: 24.7483, lng: 46.6251 },
      ],
    },
    {
      name: 'Jeddah',
      lat: 21.4858,
      lng: 39.1925,
      areas: [
        { name: 'Al Hamra', lat: 21.5169, lng: 39.1665 },
        { name: 'Al Rawdah', lat: 21.5612, lng: 39.1512 },
        { name: 'Al Balad', lat: 21.4867, lng: 39.1869 },
        { name: 'Corniche Jeddah', lat: 21.5844, lng: 39.1088 },
      ],
    },
    {
      name: 'Dammam',
      lat: 26.4207,
      lng: 50.0888,
      areas: [
        { name: 'Al Faisaliyah', lat: 26.3921, lng: 50.0442 },
        { name: 'Al Shati', lat: 26.4581, lng: 50.1197 },
        { name: 'Al Mazruiyah', lat: 26.4375, lng: 50.1165 },
      ],
    },
  ],
  IN: [
    {
      name: 'Mumbai',
      lat: 19.076,
      lng: 72.8777,
      areas: [
        { name: 'Bandra', lat: 19.0596, lng: 72.8295 },
        { name: 'Andheri', lat: 19.1136, lng: 72.8697 },
        { name: 'Colaba', lat: 18.9067, lng: 72.8147 },
        { name: 'Powai', lat: 19.1176, lng: 72.906 },
      ],
    },
    {
      name: 'New Delhi',
      lat: 28.6139,
      lng: 77.209,
      areas: [
        { name: 'Connaught Place', lat: 28.6315, lng: 77.2167 },
        { name: 'South Extension', lat: 28.5672, lng: 77.2238 },
        { name: 'Saket', lat: 28.5245, lng: 77.2066 },
        { name: 'Dwarka', lat: 28.5921, lng: 77.046 },
      ],
    },
    {
      name: 'Bengaluru',
      lat: 12.9716,
      lng: 77.5946,
      areas: [
        { name: 'Indiranagar', lat: 12.9784, lng: 77.6408 },
        { name: 'Koramangala', lat: 12.9352, lng: 77.6245 },
        { name: 'Whitefield', lat: 12.9698, lng: 77.75 },
      ],
    },
    {
      name: 'Hyderabad',
      lat: 17.385,
      lng: 78.4867,
      areas: [
        { name: 'Banjara Hills', lat: 17.4156, lng: 78.4347 },
        { name: 'Gachibowli', lat: 17.4401, lng: 78.3489 },
        { name: 'Hitech City', lat: 17.4435, lng: 78.3772 },
      ],
    },
  ],
  GB: [
    {
      name: 'London',
      lat: 51.5072,
      lng: -0.1276,
      areas: [
        { name: 'Central London (Westminster)', lat: 51.4975, lng: -0.1357 },
        { name: 'Canary Wharf', lat: 51.5054, lng: -0.0235 },
        { name: 'Camden', lat: 51.539, lng: -0.1426 },
        { name: 'Kensington', lat: 51.4991, lng: -0.1938 },
      ],
    },
    {
      name: 'Manchester',
      lat: 53.4808,
      lng: -2.2426,
      areas: [
        { name: 'Manchester City Centre', lat: 53.4808, lng: -2.2426 },
        { name: 'Salford Quays', lat: 53.4721, lng: -2.2974 },
        { name: 'Didsbury', lat: 53.4172, lng: -2.2314 },
      ],
    },
    {
      name: 'Birmingham',
      lat: 52.4862,
      lng: -1.8904,
      areas: [
        { name: 'Birmingham City Centre', lat: 52.4862, lng: -1.8904 },
        { name: 'Edgbaston', lat: 52.4666, lng: -1.9165 },
        { name: 'Solihull', lat: 52.4128, lng: -1.7782 },
      ],
    },
  ],
  US: [
    {
      name: 'New York',
      lat: 40.7128,
      lng: -74.006,
      areas: [
        { name: 'Manhattan', lat: 40.7831, lng: -73.9712 },
        { name: 'Brooklyn', lat: 40.6782, lng: -73.9442 },
        { name: 'Queens', lat: 40.7282, lng: -73.7949 },
      ],
    },
    {
      name: 'Los Angeles',
      lat: 34.0522,
      lng: -118.2437,
      areas: [
        { name: 'Downtown LA', lat: 34.0407, lng: -118.2468 },
        { name: 'Beverly Hills', lat: 34.0736, lng: -118.4004 },
        { name: 'Santa Monica', lat: 34.0195, lng: -118.4912 },
      ],
    },
    {
      name: 'Chicago',
      lat: 41.8781,
      lng: -87.6298,
      areas: [
        { name: 'The Loop', lat: 41.8786, lng: -87.6251 },
        { name: 'Lincoln Park', lat: 41.9214, lng: -87.6513 },
      ],
    },
  ],
  QA: [
    {
      name: 'Doha',
      lat: 25.2854,
      lng: 51.531,
      areas: [
        { name: 'West Bay', lat: 25.3264, lng: 51.5293 },
        { name: 'The Pearl-Qatar', lat: 25.3712, lng: 51.5515 },
        { name: 'Al Sadd', lat: 25.2845, lng: 51.5037 },
        { name: 'Msheireb Downtown', lat: 25.2869, lng: 51.5278 },
      ],
    },
    {
      name: 'Al Wakrah',
      lat: 25.1659,
      lng: 51.5976,
      areas: [
        { name: 'Al Wakrah Center', lat: 25.1715, lng: 51.6031 },
        { name: 'Al Wukair', lat: 25.1544, lng: 51.5389 },
      ],
    },
  ],
  KW: [
    {
      name: 'Kuwait City',
      lat: 29.3759,
      lng: 47.9774,
      areas: [
        { name: 'Salmiya', lat: 29.3338, lng: 48.0761 },
        { name: 'Hawalli', lat: 29.3328, lng: 48.0286 },
        { name: 'Sharq', lat: 29.3834, lng: 47.9912 },
      ],
    },
  ],
  OM: [
    {
      name: 'Muscat',
      lat: 23.588,
      lng: 58.3829,
      areas: [
        { name: 'Qurum', lat: 23.6197, lng: 58.4773 },
        { name: 'Al Khuwair', lat: 23.5919, lng: 58.4191 },
        { name: 'Muttrah', lat: 23.6213, lng: 58.5678 },
        { name: 'Seeb', lat: 23.6703, lng: 58.1891 },
      ],
    },
    {
      name: 'Salalah',
      lat: 17.0151,
      lng: 54.0924,
      areas: [
        { name: 'Al Haffa', lat: 17.0018, lng: 54.1045 },
        { name: 'Saadah', lat: 17.0581, lng: 54.1614 },
      ],
    },
  ],
  BH: [
    {
      name: 'Manama',
      lat: 26.2285,
      lng: 50.586,
      areas: [
        { name: 'Juffair', lat: 26.2134, lng: 50.6085 },
        { name: 'Seef District', lat: 26.2355, lng: 50.5359 },
        { name: 'Adliya', lat: 26.2143, lng: 50.5863 },
      ],
    },
  ],
  BD: [
    {
      name: 'Dhaka',
      lat: 23.8103,
      lng: 90.4125,
      areas: [
        { name: 'Gulshan', lat: 23.7925, lng: 90.4078 },
        { name: 'Banani', lat: 23.7937, lng: 90.4066 },
        { name: 'Dhanmondi', lat: 23.7461, lng: 90.3742 },
        { name: 'Uttara', lat: 23.8759, lng: 90.3795 },
      ],
    },
    {
      name: 'Chittagong',
      lat: 22.3569,
      lng: 91.7832,
      areas: [
        { name: 'Agrabad', lat: 22.3237, lng: 91.8132 },
        { name: 'Nasirabad', lat: 22.3646, lng: 91.8229 },
      ],
    },
  ],
  TR: [
    {
      name: 'Istanbul',
      lat: 41.0082,
      lng: 28.9784,
      areas: [
        { name: 'Taksim / Beyoglu', lat: 41.0369, lng: 28.985 },
        { name: 'Kadikoy', lat: 40.9903, lng: 29.0291 },
        { name: 'Besiktas', lat: 41.0422, lng: 29.0067 },
      ],
    },
    {
      name: 'Ankara',
      lat: 39.9334,
      lng: 32.8597,
      areas: [
        { name: 'Cankaya', lat: 39.9035, lng: 32.8597 },
        { name: 'Kizilay', lat: 39.9208, lng: 32.8541 },
      ],
    },
  ],
  EG: [
    {
      name: 'Cairo',
      lat: 30.0444,
      lng: 31.2357,
      areas: [
        { name: 'Zamalek', lat: 30.0609, lng: 31.2197 },
        { name: 'Maadi', lat: 29.9602, lng: 31.2569 },
        { name: 'New Cairo', lat: 30.0074, lng: 31.4913 },
      ],
    },
    {
      name: 'Alexandria',
      lat: 31.2001,
      lng: 29.9187,
      areas: [
        { name: 'Smouha', lat: 31.2156, lng: 29.9461 },
        { name: 'Stanley', lat: 31.2345, lng: 29.9511 },
      ],
    },
  ],
  IR: [
    {
      name: 'Tehran',
      lat: 35.6892,
      lng: 51.389,
      areas: [
        { name: 'Tajrish', lat: 35.8045, lng: 51.4275 },
        { name: 'Vanak', lat: 35.7575, lng: 51.41 },
        { name: 'Saadat Abad', lat: 35.7782, lng: 51.3742 },
      ],
    },
    {
      name: 'Mashhad',
      lat: 36.2605,
      lng: 59.6168,
      areas: [
        { name: 'Vakilabad', lat: 36.3236, lng: 59.4962 },
        { name: 'Ahmadabad', lat: 36.2869, lng: 59.5691 },
      ],
    },
  ],
  IQ: [
    {
      name: 'Baghdad',
      lat: 33.3152,
      lng: 44.3661,
      areas: [
        { name: 'Al Mansour', lat: 33.3128, lng: 44.3435 },
        { name: 'Karrada', lat: 33.3037, lng: 44.4265 },
      ],
    },
    {
      name: 'Erbil',
      lat: 36.1911,
      lng: 44.0092,
      areas: [
        { name: 'Empire World', lat: 36.1972, lng: 43.9721 },
        { name: 'Ankawa', lat: 36.2248, lng: 43.9971 },
      ],
    },
  ],
  CA: [
    {
      name: 'Toronto',
      lat: 43.6532,
      lng: -79.3832,
      areas: [
        { name: 'Downtown Toronto', lat: 43.6511, lng: -79.3837 },
        { name: 'North York', lat: 43.7615, lng: -79.4111 },
        { name: 'Scarborough', lat: 43.7764, lng: -79.2318 },
      ],
    },
    {
      name: 'Vancouver',
      lat: 49.2827,
      lng: -123.1207,
      areas: [
        { name: 'Downtown Vancouver', lat: 49.2827, lng: -123.1207 },
        { name: 'Burnaby', lat: 49.2488, lng: -122.9805 },
      ],
    },
  ],
  AU: [
    {
      name: 'Sydney',
      lat: -33.8688,
      lng: 151.2093,
      areas: [
        { name: 'Sydney CBD', lat: -33.8688, lng: 151.2093 },
        { name: 'Parramatta', lat: -33.815, lng: 151.0011 },
      ],
    },
    {
      name: 'Melbourne',
      lat: -37.8136,
      lng: 144.9631,
      areas: [
        { name: 'Melbourne CBD', lat: -37.8136, lng: 144.9631 },
        { name: 'Southbank', lat: -37.8226, lng: 144.9632 },
      ],
    },
  ],
  MY: [
    {
      name: 'Kuala Lumpur',
      lat: 3.139,
      lng: 101.6869,
      areas: [
        { name: 'KLCC / Bukit Bintang', lat: 3.1478, lng: 101.7131 },
        { name: 'Bangsar', lat: 3.1292, lng: 101.6789 },
        { name: 'Mont Kiara', lat: 3.1684, lng: 101.6518 },
      ],
    },
  ],
};

export function getCitiesForCountry(
  countryCode?: string | null,
  countryName?: string | null
): CityOption[] {
  const code = (countryCode ?? '').trim().toUpperCase();
  if (!code) return [];
  const exact = COUNTRY_CITIES_MAP[code];
  if (exact && exact.length > 0) return exact;

  // Fallback for countries outside the curated map — strictly scoped to that country (never mixed!)
  const label = (countryName ?? code).trim();
  return [
    {
      name: `${label} Capital / Central City`,
      lat: 25.0,
      lng: 45.0,
      areas: [
        { name: 'Central Business District', lat: 25.0, lng: 45.0 },
        { name: 'North District', lat: 25.04, lng: 45.02 },
        { name: 'South District', lat: 24.96, lng: 44.98 },
      ],
    },
    {
      name: `${label} Commercial Hub`,
      lat: 25.08,
      lng: 45.06,
      areas: [
        { name: 'Main Market Zone', lat: 25.08, lng: 45.06 },
        { name: 'Industrial & Logistics Zone', lat: 25.1, lng: 45.09 },
      ],
    },
  ];
}

export function getAreasForCity(
  countryCode?: string | null,
  cityName?: string | null,
  countryName?: string | null
): AreaOption[] {
  if (!cityName?.trim()) return [];
  const cities = getCitiesForCountry(countryCode, countryName);
  const matched = cities.find((c) => c.name.toLowerCase() === cityName.trim().toLowerCase());
  return matched ? matched.areas : [];
}

export function getDefaultCoordsForCountry(
  countryCode?: string | null,
  countryName?: string | null
): { lat: number; lng: number } {
  const cities = getCitiesForCountry(countryCode, countryName);
  if (cities.length > 0) {
    return { lat: cities[0].lat, lng: cities[0].lng };
  }
  return { lat: 25.2048, lng: 55.2708 };
}
