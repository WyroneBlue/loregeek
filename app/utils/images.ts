/** `@error` handler for decorative images: hide the element instead of showing a broken-image icon. */
export function hideBrokenImage(event: Event): void {
    if (event.target instanceof HTMLElement) event.target.hidden = true
}
