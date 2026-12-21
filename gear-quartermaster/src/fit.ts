interface Size {
  width: number;
  height: number;
}

export const fitScale = (content: Size, space: Size) =>
  content.width && content.height ? Math.min(1, space.width / content.width, space.height / content.height) : 1;
