// O portal já é a própria saída, e os painéis de adulto têm a deles.
const HIDDEN = ['/', '/hub', '/teacher', '/dashboard', '/parent'];

export const showsHomeButton = (pathname: string) => !HIDDEN.includes(pathname);
