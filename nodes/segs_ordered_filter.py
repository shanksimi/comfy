def _seg_metric(seg, target):
    x1, y1, x2, y2 = seg.bbox
    if target == "area(=w*h)":
        return max(0.0, float(x2 - x1)) * max(0.0, float(y2 - y1))
    if target == "width":
        return max(0.0, float(x2 - x1))
    if target == "height":
        return max(0.0, float(y2 - y1))
    if target == "x1":
        return float(x1)
    if target == "y1":
        return float(y1)
    if target == "x2":
        return float(x2)
    if target == "y2":
        return float(y2)
    if target == "confidence":
        conf = getattr(seg, "confidence", None)
        if conf is None:
            return 0.0
        if hasattr(conf, "item"):
            return float(conf.item())
        return float(conf)
    raise ValueError(f"Unsupported SEGS sort target: {target}")


class ShankSEGSOrderedFilter:
    CATEGORY = "image"
    DESCRIPTION = (
        "Sắp xếp các vùng SEGS theo diện tích, kích thước, tọa độ hoặc độ tin cậy "
        "rồi lọc lấy một khoảng phần tử. Trả về cả phần đã chọn và phần còn lại."
    )
    RETURN_TYPES = ("SEGS", "SEGS")
    RETURN_NAMES = ("filtered_SEGS", "remained_SEGS")
    OUTPUT_TOOLTIPS = (
        "Danh sách SEGS được chọn sau khi sắp xếp và cắt khoảng.",
        "Danh sách SEGS còn lại không nằm trong khoảng được chọn.",
    )
    FUNCTION = "doit"

    @classmethod
    def INPUT_TYPES(cls):
        return {
            "required": {
                "segs": ("SEGS", {"tooltip": "Tập SEGS đầu vào cần sắp xếp và lọc."}),
                "target": (
                    ["area(=w*h)", "width", "height", "x1", "y1", "x2", "y2", "confidence"],
                    {
                        "default": "area(=w*h)",
                        "tooltip": "Tiêu chí dùng để sắp xếp các vùng phát hiện.",
                    },
                ),
                "order": (
                    "BOOLEAN",
                    {
                        "default": True,
                        "label_on": "descending",
                        "label_off": "ascending",
                        "tooltip": "descending: lớn đến nhỏ; ascending: nhỏ đến lớn.",
                    },
                ),
                "take_start": (
                    "INT",
                    {
                        "default": 0,
                        "min": 0,
                        "max": 9999,
                        "step": 1,
                        "tooltip": "Vị trí bắt đầu lấy sau khi sắp xếp (0 là phần tử đầu tiên).",
                    },
                ),
                "take_count": (
                    "INT",
                    {
                        "default": 1,
                        "min": 0,
                        "max": 9999,
                        "step": 1,
                        "tooltip": "Số lượng phần tử giữ lại. Đặt 0 để lấy tất cả từ take_start.",
                    },
                ),
            }
        }

    def doit(self, segs, target, order, take_start, take_count):
        shape, seg_list = segs
        if not seg_list:
            return ((shape, []), (shape, []))

        sorted_segs = sorted(seg_list, key=lambda seg: _seg_metric(seg, target), reverse=bool(order))
        start = max(0, int(take_start))
        count = max(0, int(take_count))

        if count == 0:
            selected = sorted_segs[start:]
            remained = sorted_segs[:start]
        else:
            end = start + count
            selected = sorted_segs[start:end]
            remained = sorted_segs[:start] + sorted_segs[end:]

        return ((shape, selected), (shape, remained))

