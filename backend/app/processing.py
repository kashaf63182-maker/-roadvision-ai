
import cv2
import numpy as np
import imageio_ffmpeg
import subprocess
import os


def process_video(input_path, output_path):

    cap = cv2.VideoCapture(input_path)

    if not cap.isOpened():
        raise ValueError("Cannot open uploaded video.")

    fps = cap.get(cv2.CAP_PROP_FPS)
    width = int(cap.get(cv2.CAP_PROP_FRAME_WIDTH))
    height = int(cap.get(cv2.CAP_PROP_FRAME_HEIGHT))

    if fps <= 0:
        fps = 25

    temp_path = output_path + ".temp.mp4"

    out = cv2.VideoWriter(
        temp_path,
        cv2.VideoWriter_fourcc(*"mp4v"),
        fps,
        (width, height)
    )

    if not out.isOpened():
        cap.release()
        raise RuntimeError("Cannot create temporary video.")

    def draw_average_line(result, line_list):

        if len(line_list) == 0:
            return

        points = []

        for line in line_list:
            x1, y1, x2, y2 = map(
                int, np.asarray(line).reshape(-1)
            )
            points.append((x1, y1))
            points.append((x2, y2))

        points = np.array(points, dtype=np.float32)

        vx, vy, x, y = cv2.fitLine(
            points, cv2.DIST_L2, 0, 0.01, 0.01
        )

        vx, vy, x, y = [
            float(np.asarray(v).item())
            for v in (vx, vy, x, y)
        ]

        if abs(vy) < 0.0001:
            return

        y1 = height - 1
        y2 = int(height * 0.55)

        x1 = int(x + (y1 - y) * vx / vy)
        x2 = int(x + (y2 - y) * vx / vy)

        x1 = int(np.clip(x1, 0, width - 1))
        x2 = int(np.clip(x2, 0, width - 1))

        cv2.line(
            result,
            (x1, y1),
            (x2, y2),
            (0, 0, 255),
            5
        )

    processed_frames = 0

    try:

        while cap.isOpened():

            ret, frame = cap.read()

            if not ret:
                break

            # 1. Grayscale
            gray = cv2.cvtColor(
                frame, cv2.COLOR_BGR2GRAY
            )

            # 2. Gaussian Blur
            blur = cv2.GaussianBlur(
                gray, (5, 5), 0
            )

            # 3. Canny Edge Detection
            edges = cv2.Canny(blur, 50, 150)

            # 4. Sobel Edge Detection
            sobel_x = cv2.Sobel(
                blur, cv2.CV_64F, 1, 0, ksize=3
            )

            sobel_y = cv2.Sobel(
                blur, cv2.CV_64F, 0, 1, ksize=3
            )

            sobel = cv2.magnitude(sobel_x, sobel_y)
            sobel = cv2.convertScaleAbs(sobel)

            # 5. Region of Interest
            mask = np.zeros_like(edges)

            polygon = np.array([[
                (int(width * 0.05), height - 1),
                (int(width * 0.40), int(height * 0.55)),
                (int(width * 0.60), int(height * 0.55)),
                (int(width * 0.95), height - 1)
            ]], dtype=np.int32)

            cv2.fillPoly(mask, polygon, 255)

            roi = cv2.bitwise_and(edges, mask)

            # 6. Hough Transform
            lines = cv2.HoughLinesP(
                roi,
                1,
                np.pi / 180,
                30,
                minLineLength=25,
                maxLineGap=100
            )

            result = frame.copy()

            if lines is not None:

                left_lines = []
                right_lines = []

                for line in lines:

                    x1, y1, x2, y2 = map(
                        int, np.asarray(line).reshape(-1)
                    )

                    if x2 == x1:
                        continue

                    slope = (y2 - y1) / (x2 - x1)

                    if abs(slope) < 0.4:
                        continue

                    if slope < 0:
                        left_lines.append((x1, y1, x2, y2))
                    else:
                        right_lines.append((x1, y1, x2, y2))

                # 7. Draw road boundaries
                draw_average_line(result, left_lines)
                draw_average_line(result, right_lines)

            # 8. Project title
            cv2.putText(
                result,
                "ROAD EDGE DETECTION",
                (30, 40),
                cv2.FONT_HERSHEY_SIMPLEX,
                1,
                (0, 255, 255),
                2
            )

            # 9. Save processed frame
            out.write(result)
            processed_frames += 1

    finally:
        cap.release()
        out.release()

    # 10. Convert output to browser-compatible H.264
    try:

        ffmpeg = imageio_ffmpeg.get_ffmpeg_exe()

        command = [
            ffmpeg,
            "-y",
            "-i", temp_path,
            "-c:v", "libx264",
            "-pix_fmt", "yuv420p",
            "-movflags", "+faststart",
            "-preset", "fast",
            "-crf", "23",
            "-an",
            output_path
        ]

        subprocess.run(
            command,
            check=True,
            capture_output=True,
            text=True
        )

    except Exception as e:
        raise RuntimeError(
            f"H.264 video conversion failed: {str(e)}"
        )

    finally:
        if os.path.exists(temp_path):
            os.remove(temp_path)

    return {
        "width": width,
        "height": height,
        "fps": fps,
        "processed_frames": processed_frames
    }
