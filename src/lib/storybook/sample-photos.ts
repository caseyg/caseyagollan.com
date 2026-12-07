/** Stand-in photos for stories: flat pictures of different shapes, each with a number, so moving one shows. */
const picture = (label: string, fill: string, width: number, height: number) =>
	`data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}"><rect width="100%" height="100%" fill="${fill}"/><text x="50%" y="50%" fill="#fff" font-family="sans-serif" font-size="${height / 3}" text-anchor="middle" dominant-baseline="central">${label}</text></svg>`)}`;

export const SAMPLE_PHOTOS = [
	{ url: picture('1', '#5b6b7a', 400, 300), alt: 'A grey harbour in the morning, boats tied up along the wall.' },
	{ url: picture('2', '#7a5b5b', 300, 400), alt: 'A red brick stairwell seen from below.' },
	{ url: picture('3', '#5b7a62', 400, 400), alt: '' },
	{ url: picture('4', '#6d5b7a', 480, 270), alt: 'Purple dusk over a row of terraced houses.' },
	{ url: picture('5', '#7a715b', 400, 300), alt: '' }
];
