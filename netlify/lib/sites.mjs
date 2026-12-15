// Every website Theo watches. To add a client, add one line.
//   ga:    the "G-..." Analytics ID on their website
//   calls: their name in the AI receptionist (only if they have a receptionist number)
export const SITES = [
  { key: 'dilger-llc', name: 'Dilger L.L.C.', domain: 'dilgerllc.com', ga: 'G-BYFMXBLGSC', calls: 'dilger-llc' },
  { key: 'cabinetry', name: 'Dilger Custom Cabinetry', domain: 'dilgercustomcabinetry.com', ga: 'G-DZHT3YH5XT' },
  { key: 'alexs-cords', name: "Alex's Cords and Bundles", domain: 'alexscordsbundles.com', ga: 'G-GRHXFN2FMH', calls: 'alexs-cords' },
  { key: 'castle', name: 'Castle Coordinating', domain: 'castlecoordinating.com', ga: 'G-0M2VTC16CK' },
  { key: 'brians', name: "Brian's Plumbing & Heating", domain: 'briansplumbingheating.com', ga: 'G-GZ6F2VEHD2' },
  { key: 'fettair', name: 'Fettair Media', domain: 'fettairmedia.com', ga: 'G-D44MKQYPPK' },
];

// Your own test submissions and test calls. Theo ignores anything that matches, so it never counts as a lead.
// To hide more, add to these lists. Phone numbers are written with the country code, e.g. +13605550123.
export const TESTS = {
  emails: ['bdilger36@gmail.com'],           // also anything ending in @example.com
  phones: ['+13603164776'],                  // also any 555-555-01xx number
  names: /^(ben|benjamin|claude|test)\b|\bdilger\b|\btest\b/i,
  messages: /please ignore|test submission|\btest\b/i,
};
