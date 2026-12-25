export function rememberScroll(root: ParentNode): () => void {
    const scrolled = [...root.querySelectorAll('*')]
        .map((element) => ({ element, top: element.scrollTop, left: element.scrollLeft }))
        .filter(({ top, left }) => top !== 0 || left !== 0)
    return () => {
        for (const { element, top, left } of scrolled) {
            element.scrollTop = top
            element.scrollLeft = left
        }
    }
}
