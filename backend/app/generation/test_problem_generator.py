import math
import uuid
from typing import Dict

from app.schemas.notebook import LanguageMode, StructuredNotebook


SQRT7 = math.sqrt(7)
AX = (1 - SQRT7) / 2
AY = (1 + SQRT7) / 2
BX = (1 + SQRT7) / 2
BY = (1 - SQRT7) / 2
SQRT2 = math.sqrt(2)


def is_circle_chord_test_problem(question: str) -> bool:
    q = question.lower()
    return (
        ("x + y = 1" in q or "x+y=1" in q)
        and ("x² + y² = 4" in q or "x^2 + y^2 = 4" in q or "x^2+y^2=4" in q)
        and "adbc" in q
    )


_NARRATIONS: Dict[str, Dict[str, str]] = {
    "en": {
        "p1_seg1": "1. Understanding the Question. Before jumping into formulas, let us unpack every piece of geometric information given to us.",
        "p1_seg2": "First, we are given the circle x squared plus y squared equals 4, which has center O at (0, 0) and radius r equals 2.",
        "p1_seg3": "Second, a straight line x plus y equals 1 cuts this circle at two points A and B.",
        "p1_seg4": "A perpendicular line through the midpoint of chord AB meets the circle at C and D. Our goal is to find the area of quadrilateral ADBC, where AB and CD are the two diagonals.",
        "p1_seg5": "Now pause and ask: what thought comes to mind first? Finding coordinates of A, B, C, and D works, yet creates messy square roots. Instead, spotting symmetry around the center makes the solution clean and effortless!",
        "p2_seg1": "2. Visualizing Circle and Chord AB. First, we draw coordinate axes and sketch the circle centered at the origin O(0, 0) with radius 2.",
        "p2_seg2": "Now plot the line x plus y equals 1 passing through (0, 1) and (1, 0). It intersects the circle at points A and B, forming chord AB.",
        "p2_seg3": "Because the line x plus y equals 1 passes inside the circle, it creates a real chord AB.",
        "p3_seg1": "3. Perpendicular Bisector of AB. Let us mark the midpoint M of chord AB, and draw a perpendicular line through M meeting the circle at C and D.",
        "p3_seg2": "Connecting A, D, B, and C in order forms quadrilateral ADBC.",
        "p3_seg3": "Look closely at the green line CD! It passes straight through the center O(0, 0). Why is this not a coincidence?",
        "p4_seg1": "4. Why does CD pass through center O? Join O to A and O to B, and drop perpendicular OM onto chord AB.",
        "p4_seg2": "Notice OA equals OB equals radius 2, so center O is equidistant from A and B.",
        "p4_seg3": "Any point equidistant from A and B lies on the perpendicular bisector of AB. So O lies on CD, which makes CD a full diameter of length 2r equals 4!",
        "p5_seg1": "5. Finding Chord Length AB. Smart strategy: we do not need to solve for A and B! Instead, find the perpendicular distance d equals OM from center O to x plus y minus 1 equals 0.",
        "p5_seg2": "Using the point-to-line distance formula from (0, 0), d equals OM equals 1 divided by root 2.",
        "p5_seg3": "Now apply Pythagoras in right triangle OMA: half-chord AM equals root of r squared minus d squared, which is root of 4 minus one-half, giving root of 7 over 2.",
        "p5_seg4": "Doubling AM gives the full chord length: AB equals 2 times AM, which simplifies to root 14.",
        "p6_seg1": "6. Area of Quadrilateral ADBC. Notice diagonals AB and CD meet at 90 degrees, splitting ADBC into two triangles sharing base AB: triangle ACB and triangle ADB.",
        "p6_seg2": "Adding the areas of triangle ACB and triangle ADB gives one-half times AB times CM plus one-half times AB times MD.",
        "p6_seg3": "Factoring out one-half AB gives one-half times AB times CD. Substituting root 14 and 4 gives our final answer: Area of ADBC equals 2 root 14 square units!",
        "p7_seg1": "7. Verification and Summary. Solving x plus y equals 1 with its perpendicular y equals x gives midpoint M at one-half comma one-half, and C and D at plus or minus root 2 comma root 2, confirming diameter CD equals 4.",
        "p7_seg2": "Solving x squared plus (1 minus x) squared equals 4 confirms chord AB equals root 14, and area equals one-half times 4 times root 14 equals 2 root 14.",
        "p7_seg3": "Teacher takeaway: whenever a problem mentions the perpendicular bisector of a chord of a circle, remember it passes through the center and forms a diameter!",
    },
    "hinglish": {
        "p1_seg1": "1. Question ko samajhna. Seedha formula lagane se pehle, aaiye dekhte hain ki question mein kya-kya geometric information di gayi hai.",
        "p1_seg2": "Sabse pehle hamein diya hai circle x squared plus y squared equals 4, jiska center O(0, 0) par hai aur radius r equals 2 hai.",
        "p1_seg3": "Doosri cheez, ek straight line x plus y equals 1 is circle ko do points A aur B par cut karti hai.",
        "p1_seg4": "Chord AB ke midpoint M se ek perpendicular line circle ko C aur D par milti hai. Hamein quadrilateral ADBC ka area nikalna hai, jahan AB aur CD iske do diagonals hain.",
        "p1_seg5": "Ab ek minute ruk kar socho: sabse pehla thought kya aata hai? A, B, C aur D ke coordinates solve karna kaam karega, par usme square roots messy ho jayenge. Iske bajaye symmetry aur perpendicular diagonals dekhna solution ko bilkul easy bana deta hai!",
        "p2_seg1": "2. Circle aur Chord AB ko visualize karna. Pehle coordinate axes par origin O(0, 0) ke around radius 2 ka circle draw karte hain.",
        "p2_seg2": "Ab line x plus y equals 1 plot karte hain jo (0, 1) aur (1, 0) se guzarti hai. Yeh circle ko points A aur B par kaat-kar chord AB banati hai.",
        "p2_seg3": "Kyunki line x plus y equals 1 circle ke andar se guzarti hai, yeh ek real chord AB banati hai.",
        "p3_seg1": "3. AB ka Perpendicular Bisector. Ab chord AB ka midpoint M mark karte hain, aur M se AB ke perpendicular line draw karte hain jo circle ko C aur D par milti hai.",
        "p3_seg2": "Points A, D, B aur C ko order mein jodne par quadrilateral ADBC banta hai.",
        "p3_seg3": "Green line CD ko dhyan se dekho! Yeh seedha center O(0, 0) se pass ho rahi hai. Aisa hamesha kyun hota hai?",
        "p4_seg1": "4. CD center O se kyun guzarti hai? Center O ko A aur B se join karo, aur chord AB par perpendicular OM daalo.",
        "p4_seg2": "Dekho OA aur OB dono radius 2 ke barabar hain, matlab center O, A aur B se equal distance par hai.",
        "p4_seg3": "Jo bhi point A aur B se equal distance par ho, woh perpendicular bisector par hota hai. Isliye O line CD par hai, aur CD ek diameter hai jiski length 2r equals 4 hai!",
        "p5_seg1": "5. Chord Length AB nikalna. Smart strategy: hamein A aur B ke coordinates nikalne ki zaroorat nahi hai! Bas center O se line x plus y minus 1 equals 0 ka distance d equals OM nikalte hain.",
        "p5_seg2": "Origin (0, 0) se point-to-line distance formula lagane par, d equals OM aata hai 1 upon root 2.",
        "p5_seg3": "Ab right triangle OMA mein Pythagoras lagao: half-chord AM equals root of r squared minus d squared, yani root of 4 minus half, jo aata hai root 7 by 2.",
        "p5_seg4": "AM ko double karne par poori chord AB ki length milti hai: AB equals 2 times AM, yani root 14.",
        "p6_seg1": "6. Quadrilateral ADBC ka Area. Diagonals AB aur CD 90 degrees par milte hain, isliye ADBC do triangles mein bat jaata hai: triangle ACB aur triangle ADB.",
        "p6_seg2": "Triangle ACB aur triangle ADB ke areas add karne par milta hai half AB times CM plus half AB times MD.",
        "p6_seg3": "Half AB common lene par area ban jaata hai half times AB times CD. Root 14 aur 4 rakhne par final answer aata hai: 2 root 14 square units!",
        "p7_seg1": "7. Verification aur Summary. Line x plus y equals 1 aur perpendicular y equals x ko solve karne par midpoint M(1/2, 1/2) aur C, D plus-minus root 2 comma root 2 milte hain, jo confirm karta hai ki CD equals 4 hai.",
        "p7_seg2": "Quadratic x squared plus (1 minus x) squared equals 4 solve karne par AB equals root 14 aata hai, aur area half times 4 times root 14 equals 2 root 14 verify hota hai.",
        "p7_seg3": "Teacher takeaway: jab bhi kisi question mein circle ki chord ka perpendicular bisector aaye, yaad rakho woh hamesha center se guzarkar diameter banata hai!",
    },
}


_EXPRESSION_PROFILES: Dict[str, Dict[str, object]] = {
    "p1_seg1": {"tone_style": "warm_intro", "pace": 0.96, "pitch": 0.04, "loudness": 1.0, "temperature": 0.72},
    "p1_seg4": {"tone_style": "curious", "pace": 0.95, "pitch": 0.06, "loudness": 1.04, "temperature": 0.74},
    "p1_seg5": {"tone_style": "curious", "pace": 0.95, "pitch": 0.06, "loudness": 1.05, "temperature": 0.76},
    "p3_seg3": {"tone_style": "curious", "pace": 0.92, "pitch": 0.08, "loudness": 1.06, "temperature": 0.78},
    "p4_seg2": {"tone_style": "aha_moment", "pace": 0.95, "pitch": 0.08, "loudness": 1.08, "temperature": 0.76},
    "p4_seg3": {"tone_style": "aha_moment", "pace": 0.94, "pitch": 0.1, "loudness": 1.1, "temperature": 0.78},
    "p5_seg1": {"tone_style": "curious", "pace": 0.96, "pitch": 0.06, "loudness": 1.04, "temperature": 0.72},
    "p6_seg3": {"tone_style": "aha_moment", "pace": 0.94, "pitch": 0.1, "loudness": 1.12, "temperature": 0.78},
    "p7_seg3": {"tone_style": "takeaway", "pace": 0.94, "pitch": 0.05, "loudness": 1.05, "temperature": 0.72},
}


def build_test_problem_notebook(
    question: str,
    language: LanguageMode = "en",
    notebook_id: str | None = None,
) -> StructuredNotebook:
    """
    Constructs the mathematically verified, 7-page pedagogical notebook for the
    circle-chord ADBC geometry test problem with 1-to-1 aligned narration segments.
    """
    narr = _NARRATIONS.get(language, _NARRATIONS["en"])
    nb_id = notebook_id or f"nb_{uuid.uuid4().hex[:12]}"

    raw = {
        "notebook_id": nb_id,
        "schema_version": "1.0",
        "language": language,
        "question": question,
        "givens": [
            "Circle equation: x² + y² = 4 (center O(0, 0), radius r = 2)",
            "Line equation: x + y = 1 meets the circle at A and B",
            "Line perpendicular to AB through midpoint M of AB meets circle at C and D",
        ],
        "unknowns": ["Area of quadrilateral ADBC"],
        "final_answer": "2√14 sq. units",
        "verification_steps": [
            "Midpoint M(1/2, 1/2) satisfies both x + y = 1 and perpendicular y = x.",
            "Perpendicular bisector y = x passes through center O(0, 0), confirming |CD| = 2r = 4.",
            "Distance d = OM = 1/√2 gives |AM| = √(4 - 1/2) = √(7/2) and |AB| = √14.",
            "Area(ADBC) = 1/2 · |AB| · |CD| = 1/2 · √14 · 4 = 2√14.",
        ],
        "pages": [
            # =========================================================
            # PAGE 1: Understanding the Question (4 matched segments)
            # =========================================================
            {
                "page_id": "page_1",
                "page_number": 1,
                "title": "Step 1: Understanding What the Question Asks",
                "stage_goal": "Identify the given curves, points of intersection, and the target area.",
                "segments": [
                    {
                        "segment_id": "p1_seg1",
                        "narration_text": narr["p1_seg1"],
                        "audio_duration_ms": 4800,
                        "operations": [
                            {
                                "op_id": "p1_op1",
                                "semantic_id": "p1_heading",
                                "op_type": "write_heading",
                                "start_offset_ms": 0,
                                "duration_ms": 1400,
                                "payload": {"text": "1. Understanding the Question", "pageBadge": "Stage 1 of 7"},
                            },
                            {
                                "op_id": "p1_op2",
                                "semantic_id": "p1_intro",
                                "op_type": "reveal_text",
                                "start_offset_ms": 1500,
                                "duration_ms": 3000,
                                "payload": {
                                    "text": "Before jumping into formulas, let us unpack every piece of geometric information given to us:",
                                    "tone": "normal",
                                },
                            },
                        ],
                        "attention_cues": [],
                    },
                    {
                        "segment_id": "p1_seg2",
                        "narration_text": narr["p1_seg2"],
                        "audio_duration_ms": 5000,
                        "operations": [
                            {
                                "op_id": "p1_op3",
                                "semantic_id": "eq_circle",
                                "op_type": "render_equation",
                                "start_offset_ms": 100,
                                "duration_ms": 3600,
                                "payload": {
                                    "latex": "\\text{Circle: } \\; x^2 + y^2 = 4 \\quad \\Rightarrow \\quad O = (0,0),\\; r = 2",
                                    "label": "Given Circle",
                                    "tone": "blue",
                                },
                            },
                            {
                                "op_id": "p1_op3_ul",
                                "semantic_id": "p1_hl_circle",
                                "op_type": "underline_expression",
                                "start_offset_ms": 3700,
                                "duration_ms": 1000,
                                "payload": {"target_id": "eq_circle", "color": "blue"},
                            },
                        ],
                        "attention_cues": [
                            {"cue_id": "cue_p1_1", "gesture": "point_at", "target_id": "eq_circle", "start_offset_ms": 1800, "duration_ms": 2800},
                        ],
                    },
                    {
                        "segment_id": "p1_seg3",
                        "narration_text": narr["p1_seg3"],
                        "audio_duration_ms": 4200,
                        "operations": [
                            {
                                "op_id": "p1_op4",
                                "semantic_id": "eq_line",
                                "op_type": "render_equation",
                                "start_offset_ms": 100,
                                "duration_ms": 3600,
                                "payload": {
                                    "latex": "\\text{Line: } \\; x + y = 1 \\quad \\text{(meets circle at } A \\text{ and } B\\text{)}",
                                    "label": "Secant Line",
                                    "tone": "blue",
                                },
                            },
                        ],
                        "attention_cues": [
                            {"cue_id": "cue_p1_2", "gesture": "point_at", "target_id": "eq_line", "start_offset_ms": 1500, "duration_ms": 2400},
                        ],
                    },
                    {
                        "segment_id": "p1_seg4",
                        "narration_text": narr["p1_seg4"],
                        "audio_duration_ms": 6200,
                        "operations": [
                            {
                                "op_id": "p1_op5",
                                "semantic_id": "p1_perpendicular_note",
                                "op_type": "reveal_text",
                                "start_offset_ms": 0,
                                "duration_ms": 2700,
                                "payload": {
                                    "text": "A perpendicular line through the midpoint M of chord AB meets the circle at C and D.",
                                    "tone": "normal",
                                },
                            },
                            {
                                "op_id": "p1_op6",
                                "semantic_id": "p1_goal_callout",
                                "op_type": "callout_note",
                                "start_offset_ms": 2800,
                                "duration_ms": 3000,
                                "payload": {
                                    "title": "Target Unknown",
                                    "text": "Find Area(ADBC). Notice the order of vertices: A → D → B → C means AB and CD are the two diagonals!",
                                    "tone": "red",
                                },
                            },
                        ],
                        "attention_cues": [
                            {"cue_id": "cue_p1_3", "gesture": "spotlight", "target_id": "p1_goal_callout", "start_offset_ms": 3200, "duration_ms": 2700},
                        ],
                    },
                    {
                        "segment_id": "p1_seg5",
                        "narration_text": narr["p1_seg5"],
                        "audio_duration_ms": 6200,
                        "operations": [
                            {
                                "op_id": "p1_op7",
                                "semantic_id": "p1_thought_callout",
                                "op_type": "callout_note",
                                "start_offset_ms": 200,
                                "duration_ms": 5500,
                                "payload": {
                                    "title": "Teacher Thought Process: Brute Force vs. Symmetry",
                                    "text": "First instinct: solve for A, B, C, D directly. Better path: use circle symmetry and perpendicular diagonals AB ⊥ CD!",
                                    "tone": "blue",
                                },
                            },
                        ],
                        "attention_cues": [
                            {"cue_id": "cue_p1_4", "gesture": "point_at", "target_id": "p1_thought_callout", "start_offset_ms": 2500, "duration_ms": 3200},
                        ],
                    },
                ],
            },
            # =========================================================
            # PAGE 2: Visualizing Circle & Chord AB (3 matched segments)
            # =========================================================
            {
                "page_id": "page_2",
                "page_number": 2,
                "title": "Step 2: Visualizing the Circle and Chord AB",
                "stage_goal": "Sketch the circle centered at the origin and plot the chord x + y = 1.",
                "segments": [
                    {
                        "segment_id": "p2_seg1",
                        "narration_text": narr["p2_seg1"],
                        "audio_duration_ms": 6200,
                        "operations": [
                            {
                                "op_id": "p2_op1",
                                "semantic_id": "p2_heading",
                                "op_type": "write_heading",
                                "start_offset_ms": 0,
                                "duration_ms": 1400,
                                "payload": {"text": "2. Visualizing Circle & Chord AB", "pageBadge": "Stage 2 of 7"},
                            },
                            {
                                "op_id": "p2_op2",
                                "semantic_id": "p2_diagram_base",
                                "op_type": "draw_diagram",
                                "start_offset_ms": 1400,
                                "duration_ms": 4500,
                                "payload": {
                                    "diagram_id": "diag_p2",
                                    "primitive_ids": ["p2_axes", "p2_circle_O", "p2_point_O"],
                                    "bounds": {"xMin": -3.2, "xMax": 3.2, "yMin": -2.8, "yMax": 2.8},
                                    "primitives": [
                                        {"semantic_id": "p2_axes", "kind": "axes", "params": {"step": 1}},
                                        {"semantic_id": "p2_circle_O", "kind": "circle", "color": "primary", "params": {"cx": 0, "cy": 0, "r": 2}},
                                        {"semantic_id": "p2_point_O", "kind": "point", "color": "primary", "params": {"x": 0, "y": 0, "label": "O(0,0)", "labelOffset": [-34, 18]}},
                                        {"semantic_id": "p2_line_AB", "kind": "line", "color": "blue", "params": {"x1": -1.5, "y1": 2.5, "x2": 2.5, "y2": -1.5, "infinite": True, "dashed": True}},
                                        {"semantic_id": "p2_chord_AB", "kind": "chord", "color": "blue", "params": {"x1": AX, "y1": AY, "x2": BX, "y2": BY}},
                                        {"semantic_id": "p2_point_A", "kind": "point", "color": "blue", "params": {"x": AX, "y": AY, "label": "A", "labelOffset": [-16, -10]}},
                                        {"semantic_id": "p2_point_B", "kind": "point", "color": "blue", "params": {"x": BX, "y": BY, "label": "B", "labelOffset": [12, 12]}},
                                    ],
                                },
                            },
                        ],
                        "attention_cues": [
                            {"cue_id": "cue_p2_1", "gesture": "trace_path", "target_id": "p2_circle_O", "start_offset_ms": 2900, "duration_ms": 2600},
                        ],
                    },
                    {
                        "segment_id": "p2_seg2",
                        "narration_text": narr["p2_seg2"],
                        "audio_duration_ms": 6000,
                        "operations": [
                            {
                                "op_id": "p2_op3",
                                "semantic_id": "p2_diagram_chord",
                                "op_type": "draw_diagram",
                                "start_offset_ms": 100,
                                "duration_ms": 5400,
                                "payload": {
                                    "diagram_id": "diag_p2",
                                    "primitive_ids": ["p2_line_AB", "p2_chord_AB", "p2_point_A", "p2_point_B"],
                                },
                            },
                        ],
                        "attention_cues": [
                            {"cue_id": "cue_p2_2", "gesture": "trace_path", "target_id": "p2_chord_AB", "start_offset_ms": 1600, "duration_ms": 1800},
                            {"cue_id": "cue_p2_3", "gesture": "point_at", "target_id": "p2_point_A", "start_offset_ms": 3500, "duration_ms": 1100},
                            {"cue_id": "cue_p2_4", "gesture": "point_at", "target_id": "p2_point_B", "start_offset_ms": 4700, "duration_ms": 1100},
                        ],
                    },
                    {
                        "segment_id": "p2_seg3",
                        "narration_text": narr["p2_seg3"],
                        "audio_duration_ms": 4200,
                        "operations": [
                            {
                                "op_id": "p2_op4",
                                "semantic_id": "p2_text_chord",
                                "op_type": "reveal_text",
                                "start_offset_ms": 100,
                                "duration_ms": 3800,
                                "payload": {
                                    "text": "Since the line x + y = 1 passes inside the circle (through (0,1) and (1,0)), it creates a real chord AB.",
                                    "tone": "blue",
                                },
                            },
                        ],
                        "attention_cues": [
                            {"cue_id": "cue_p2_5", "gesture": "trace_highlight", "target_id": "p2_chord_AB", "start_offset_ms": 1000, "duration_ms": 2500},
                        ],
                    },
                ],
            },
            # =========================================================
            # PAGE 3: Perpendicular Bisector CD (3 matched segments)
            # =========================================================
            {
                "page_id": "page_3",
                "page_number": 3,
                "title": "Step 3: Constructing the Perpendicular Through Midpoint M",
                "stage_goal": "Locate midpoint M of chord AB and draw the perpendicular meeting the circle at C and D.",
                "segments": [
                    {
                        "segment_id": "p3_seg1",
                        "narration_text": narr["p3_seg1"],
                        "audio_duration_ms": 6200,
                        "operations": [
                            {
                                "op_id": "p3_op1",
                                "semantic_id": "p3_heading",
                                "op_type": "write_heading",
                                "start_offset_ms": 0,
                                "duration_ms": 1300,
                                "payload": {"text": "3. Perpendicular Bisector of AB", "pageBadge": "Stage 3 of 7"},
                            },
                            {
                                "op_id": "p3_op2",
                                "semantic_id": "p3_diagram_construct",
                                "op_type": "draw_diagram",
                                "start_offset_ms": 1300,
                                "duration_ms": 4700,
                                "payload": {
                                    "diagram_id": "diag_p3",
                                    "primitive_ids": [
                                        "p3_axes", "p3_circle", "p3_point_O", "p3_chord_AB",
                                        "p3_point_A", "p3_point_B", "p3_point_M", "p3_perp_CD",
                                        "p3_right_angle", "p3_point_C", "p3_point_D",
                                    ],
                                    "bounds": {"xMin": -3.2, "xMax": 3.2, "yMin": -2.8, "yMax": 2.8},
                                    "primitives": [
                                        {"semantic_id": "p3_axes", "kind": "axes", "params": {"step": 1}},
                                        {"semantic_id": "p3_circle", "kind": "circle", "color": "primary", "params": {"cx": 0, "cy": 0, "r": 2}},
                                        {"semantic_id": "p3_point_O", "kind": "point", "color": "primary", "params": {"x": 0, "y": 0, "label": "O", "labelOffset": [-18, 16]}},
                                        {"semantic_id": "p3_chord_AB", "kind": "chord", "color": "blue", "params": {"x1": AX, "y1": AY, "x2": BX, "y2": BY}},
                                        {"semantic_id": "p3_point_A", "kind": "point", "color": "blue", "params": {"x": AX, "y": AY, "label": "A", "labelOffset": [-16, -8]}},
                                        {"semantic_id": "p3_point_B", "kind": "point", "color": "blue", "params": {"x": BX, "y": BY, "label": "B", "labelOffset": [12, 12]}},
                                        {"semantic_id": "p3_point_M", "kind": "point", "color": "green", "params": {"x": 0.5, "y": 0.5, "label": "M", "labelOffset": [10, -10]}},
                                        {"semantic_id": "p3_perp_CD", "kind": "perpendicular", "color": "green", "params": {"x1": -SQRT2, "y1": -SQRT2, "x2": SQRT2, "y2": SQRT2}},
                                        {"semantic_id": "p3_right_angle", "kind": "angle_marker", "color": "green", "params": {"vertex": [0.5, 0.5], "p1": [BX, BY], "p2": [SQRT2, SQRT2], "rightAngle": True, "radiusPx": 14}},
                                        {"semantic_id": "p3_point_C", "kind": "point", "color": "red", "params": {"x": SQRT2, "y": SQRT2, "label": "C", "labelOffset": [10, -10]}},
                                        {"semantic_id": "p3_point_D", "kind": "point", "color": "red", "params": {"x": -SQRT2, "y": -SQRT2, "label": "D", "labelOffset": [-18, 16]}},
                                    ],
                                },
                            },
                        ],
                        "attention_cues": [
                            {"cue_id": "cue_p3_1", "gesture": "point_at", "target_id": "p3_point_M", "start_offset_ms": 3000, "duration_ms": 1200},
                            {"cue_id": "cue_p3_2", "gesture": "trace_path", "target_id": "p3_perp_CD", "start_offset_ms": 4300, "duration_ms": 1700},
                        ],
                    },
                    {
                        "segment_id": "p3_seg2",
                        "narration_text": narr["p3_seg2"],
                        "audio_duration_ms": 4000,
                        "operations": [
                            {
                                "op_id": "p3_op3_text",
                                "semantic_id": "p3_quad_text",
                                "op_type": "reveal_text",
                                "start_offset_ms": 0,
                                "duration_ms": 2200,
                                "payload": {
                                    "text": "Connecting A, D, B, and C in order forms quadrilateral ADBC.",
                                    "tone": "red",
                                },
                            },
                            {
                                "op_id": "p3_op3",
                                "semantic_id": "p3_quad_outline",
                                "op_type": "draw_diagram",
                                "start_offset_ms": 400,
                                "duration_ms": 3100,
                                "payload": {
                                    "diagram_id": "diag_p3",
                                    "primitive_ids": ["p3_quad_ADBC"],
                                    "extraPrimitives": [
                                        {
                                            "semantic_id": "p3_quad_ADBC",
                                            "kind": "polygon",
                                            "color": "red",
                                            "fill": "rgba(185, 28, 28, 0.08)",
                                            "params": {"points": [[AX, AY], [-SQRT2, -SQRT2], [BX, BY], [SQRT2, SQRT2]]},
                                        }
                                    ],
                                },
                            },
                        ],
                        "attention_cues": [],
                    },
                    {
                        "segment_id": "p3_seg3",
                        "narration_text": narr["p3_seg3"],
                        "audio_duration_ms": 5200,
                        "operations": [
                            {
                                "op_id": "p3_op4",
                                "semantic_id": "p3_obs_note",
                                "op_type": "callout_note",
                                "start_offset_ms": 200,
                                "duration_ms": 4500,
                                "payload": {
                                    "title": "Look at the Diagram!",
                                    "text": "Green line CD passes straight through center O(0,0). Why is this not a coincidence?",
                                    "tone": "green",
                                },
                            },
                        ],
                        "attention_cues": [
                            {"cue_id": "cue_p3_3", "gesture": "point_at", "target_id": "p3_point_O", "start_offset_ms": 1800, "duration_ms": 2600},
                        ],
                    },
                ],
            },
            # =========================================================
            # PAGE 4: Key Geometric Insight (3 matched segments)
            # =========================================================
            {
                "page_id": "page_4",
                "page_number": 4,
                "title": "Step 4: The Key Geometric Insight",
                "stage_goal": "Prove why CD passes through O and therefore has length equal to the diameter 2r = 4.",
                "segments": [
                    {
                        "segment_id": "p4_seg1",
                        "narration_text": narr["p4_seg1"],
                        "audio_duration_ms": 5400,
                        "operations": [
                            {
                                "op_id": "p4_op1",
                                "semantic_id": "p4_heading",
                                "op_type": "write_heading",
                                "start_offset_ms": 0,
                                "duration_ms": 1400,
                                "payload": {"text": "4. Why Does CD Pass Through Center O?", "pageBadge": "Stage 4 of 7"},
                            },
                            {
                                "op_id": "p4_op2",
                                "semantic_id": "p4_diagram_iso",
                                "op_type": "draw_diagram",
                                "start_offset_ms": 1400,
                                "duration_ms": 3800,
                                "payload": {
                                    "diagram_id": "diag_p4",
                                    "bounds": {"xMin": -2.6, "xMax": 2.6, "yMin": -2.4, "yMax": 2.4},
                                    "primitive_ids": [
                                        "p4_circle", "p4_chord_AB", "p4_rad_OA", "p4_rad_OB",
                                        "p4_seg_OM", "p4_pt_O", "p4_pt_A", "p4_pt_B", "p4_pt_M", "p4_ra",
                                    ],
                                    "primitives": [
                                        {"semantic_id": "p4_circle", "kind": "circle", "color": "primary", "params": {"cx": 0, "cy": 0, "r": 2}},
                                        {"semantic_id": "p4_chord_AB", "kind": "chord", "color": "blue", "params": {"x1": AX, "y1": AY, "x2": BX, "y2": BY}},
                                        {"semantic_id": "p4_rad_OA", "kind": "segment", "color": "red", "params": {"x1": 0, "y1": 0, "x2": AX, "y2": AY}},
                                        {"semantic_id": "p4_rad_OB", "kind": "segment", "color": "red", "params": {"x1": 0, "y1": 0, "x2": BX, "y2": BY}},
                                        {"semantic_id": "p4_seg_OM", "kind": "segment", "color": "green", "params": {"x1": 0, "y1": 0, "x2": 0.5, "y2": 0.5, "dashed": True}},
                                        {"semantic_id": "p4_pt_O", "kind": "point", "color": "primary", "params": {"x": 0, "y": 0, "label": "O", "labelOffset": [-16, 14]}},
                                        {"semantic_id": "p4_pt_A", "kind": "point", "color": "blue", "params": {"x": AX, "y": AY, "label": "A", "labelOffset": [-16, -8]}},
                                        {"semantic_id": "p4_pt_B", "kind": "point", "color": "blue", "params": {"x": BX, "y": BY, "label": "B", "labelOffset": [10, 12]}},
                                        {"semantic_id": "p4_pt_M", "kind": "point", "color": "green", "params": {"x": 0.5, "y": 0.5, "label": "M", "labelOffset": [10, -8]}},
                                        {"semantic_id": "p4_ra", "kind": "angle_marker", "color": "green", "params": {"vertex": [0.5, 0.5], "p1": [0, 0], "p2": [BX, BY], "rightAngle": True, "radiusPx": 12}},
                                    ],
                                },
                            },
                        ],
                        "attention_cues": [],
                    },
                    {
                        "segment_id": "p4_seg2",
                        "narration_text": narr["p4_seg2"],
                        "audio_duration_ms": 4800,
                        "operations": [
                            {
                                "op_id": "p4_op3",
                                "semantic_id": "p4_eq_equidistant",
                                "op_type": "render_equation",
                                "start_offset_ms": 100,
                                "duration_ms": 4200,
                                "payload": {
                                    "latex": "OA = OB = r = 2 \\;\\Rightarrow\\; O \\text{ equidistant from } A, B",
                                    "label": "Isosceles △OAB",
                                    "tone": "green",
                                },
                            },
                        ],
                        "attention_cues": [
                            {"cue_id": "cue_p4_1", "gesture": "trace_highlight", "target_id": "p4_rad_OA", "start_offset_ms": 300, "duration_ms": 1800},
                            {"cue_id": "cue_p4_2", "gesture": "trace_highlight", "target_id": "p4_rad_OB", "start_offset_ms": 2200, "duration_ms": 1800},
                        ],
                    },
                    {
                        "segment_id": "p4_seg3",
                        "narration_text": narr["p4_seg3"],
                        "audio_duration_ms": 6600,
                        "operations": [
                            {
                                "op_id": "p4_op4",
                                "semantic_id": "p4_text_theorem",
                                "op_type": "reveal_text",
                                "start_offset_ms": 0,
                                "duration_ms": 2800,
                                "payload": {
                                    "text": "Any point equidistant from A and B must lie on the perpendicular bisector of AB.",
                                    "tone": "normal",
                                },
                            },
                            {
                                "op_id": "p4_op5",
                                "semantic_id": "eq_diameter_CD",
                                "op_type": "render_equation",
                                "start_offset_ms": 2900,
                                "duration_ms": 2400,
                                "payload": {
                                    "latex": "O \\in CD \\quad \\Rightarrow \\quad |CD| = 2r = 2(2) = 4",
                                    "label": "First Diagonal",
                                    "tone": "green",
                                },
                            },
                            {
                                "op_id": "p4_op6",
                                "semantic_id": "p4_circle_cd",
                                "op_type": "circle_value",
                                "start_offset_ms": 5300,
                                "duration_ms": 1100,
                                "payload": {"target_id": "eq_diameter_CD", "color": "green"},
                            },
                        ],
                        "attention_cues": [
                            {"cue_id": "cue_p4_3", "gesture": "point_at", "target_id": "eq_diameter_CD", "start_offset_ms": 3800, "duration_ms": 2400},
                        ],
                    },
                ],
            },
            # =========================================================
            # PAGE 5: Finding Chord Length |AB| (4 matched segments)
            # =========================================================
            {
                "page_id": "page_5",
                "page_number": 5,
                "title": "Step 5: Computing the Length of Chord AB",
                "stage_goal": "Find distance d = OM from the origin to x + y = 1, then use Pythagoras in △OMA.",
                "segments": [
                    {
                        "segment_id": "p5_seg1",
                        "narration_text": narr["p5_seg1"],
                        "audio_duration_ms": 6200,
                        "operations": [
                            {
                                "op_id": "p5_op1",
                                "semantic_id": "p5_heading",
                                "op_type": "write_heading",
                                "start_offset_ms": 0,
                                "duration_ms": 1300,
                                "payload": {"text": "5. Finding Chord Length |AB| Without Solving for A & B", "pageBadge": "Stage 5 of 7"},
                            },
                            {
                                "op_id": "p5_op2",
                                "semantic_id": "p5_tip",
                                "op_type": "callout_note",
                                "start_offset_ms": 1400,
                                "duration_ms": 4400,
                                "payload": {
                                    "title": "Smart Strategy",
                                    "text": "Avoid solving for A and B! Find distance d = OM from O(0,0) to x + y - 1 = 0 instead.",
                                    "tone": "blue",
                                },
                            },
                        ],
                        "attention_cues": [],
                    },
                    {
                        "segment_id": "p5_seg2",
                        "narration_text": narr["p5_seg2"],
                        "audio_duration_ms": 4500,
                        "operations": [
                            {
                                "op_id": "p5_op3",
                                "semantic_id": "eq_distance_OM",
                                "op_type": "render_equation",
                                "start_offset_ms": 100,
                                "duration_ms": 4000,
                                "payload": {
                                    "latex": "d = OM = \\frac{|0 + 0 - 1|}{\\sqrt{1^2 + 1^2}} = \\frac{1}{\\sqrt{2}}",
                                    "label": "Center-to-Chord Distance",
                                    "tone": "blue",
                                },
                            },
                        ],
                        "attention_cues": [
                            {"cue_id": "cue_p5_1", "gesture": "point_at", "target_id": "eq_distance_OM", "start_offset_ms": 1800, "duration_ms": 2400},
                        ],
                    },
                    {
                        "segment_id": "p5_seg3",
                        "narration_text": narr["p5_seg3"],
                        "audio_duration_ms": 5800,
                        "operations": [
                            {
                                "op_id": "p5_op4",
                                "semantic_id": "eq_pythagoras_AM",
                                "op_type": "render_equation",
                                "start_offset_ms": 100,
                                "duration_ms": 4500,
                                "payload": {
                                    "latex": "AM = \\sqrt{r^2 - d^2} = \\sqrt{2^2 - \\left(\\frac{1}{\\sqrt{2}}\\right)^2} = \\sqrt{4 - \\frac{1}{2}} = \\sqrt{\\frac{7}{2}}",
                                    "label": "Pythagoras in △OMA",
                                    "tone": "normal",
                                },
                            },
                            {
                                "op_id": "p5_op6",
                                "semantic_id": "p5_arrow_link",
                                "op_type": "connect_arrow",
                                "start_offset_ms": 3400,
                                "duration_ms": 1800,
                                "payload": {"from_id": "eq_distance_OM", "to_id": "eq_pythagoras_AM", "color": "blue", "label": "Substitute d"},
                            },
                        ],
                        "attention_cues": [],
                    },
                    {
                        "segment_id": "p5_seg4",
                        "narration_text": narr["p5_seg4"],
                        "audio_duration_ms": 4800,
                        "operations": [
                            {
                                "op_id": "p5_op5",
                                "semantic_id": "eq_chord_AB",
                                "op_type": "render_equation",
                                "start_offset_ms": 100,
                                "duration_ms": 3400,
                                "payload": {
                                    "latex": "|AB| = 2 \\cdot AM = 2\\sqrt{\\frac{7}{2}} = \\sqrt{4 \\cdot \\frac{7}{2}} = \\sqrt{14}",
                                    "label": "Second Diagonal",
                                    "tone": "green",
                                },
                            },
                            {
                                "op_id": "p5_op7",
                                "semantic_id": "p5_hl_ab",
                                "op_type": "highlight_equation",
                                "start_offset_ms": 3500,
                                "duration_ms": 1100,
                                "payload": {"target_id": "eq_chord_AB", "color": "green"},
                            },
                        ],
                        "attention_cues": [
                            {"cue_id": "cue_p5_2", "gesture": "point_at", "target_id": "eq_chord_AB", "start_offset_ms": 1800, "duration_ms": 2700},
                        ],
                    },
                ],
            },
            # =========================================================
            # PAGE 6: Area of Quadrilateral ADBC (3 matched segments)
            # =========================================================
            {
                "page_id": "page_6",
                "page_number": 6,
                "title": "Step 6: Computing the Area of Quadrilateral ADBC",
                "stage_goal": "Use perpendicular diagonals AB and CD to calculate Area(ADBC) = 2√14.",
                "segments": [
                    {
                        "segment_id": "p6_seg1",
                        "narration_text": narr["p6_seg1"],
                        "audio_duration_ms": 6000,
                        "operations": [
                            {
                                "op_id": "p6_op1",
                                "semantic_id": "p6_heading",
                                "op_type": "write_heading",
                                "start_offset_ms": 0,
                                "duration_ms": 1200,
                                "payload": {"text": "6. Area of Quadrilateral ADBC", "pageBadge": "Stage 6 of 7"},
                            },
                            {
                                "op_id": "p6_op2",
                                "semantic_id": "p6_diagram_area",
                                "op_type": "draw_diagram",
                                "start_offset_ms": 1200,
                                "duration_ms": 4400,
                                "payload": {
                                    "diagram_id": "diag_p6",
                                    "bounds": {"xMin": -2.5, "xMax": 2.5, "yMin": -2.3, "yMax": 2.3},
                                    "primitive_ids": [
                                        "p6_circle", "p6_tri_top", "p6_tri_bot", "p6_diag_AB",
                                        "p6_diag_CD", "p6_ra", "p6_dist_AB", "p6_pt_A",
                                        "p6_pt_D", "p6_pt_B", "p6_pt_C",
                                    ],
                                    "primitives": [
                                        {"semantic_id": "p6_circle", "kind": "circle", "color": "muted", "params": {"cx": 0, "cy": 0, "r": 2}},
                                        {"semantic_id": "p6_tri_top", "kind": "triangle", "color": "blue", "fill": "rgba(29, 78, 216, 0.10)", "params": {"points": [[AX, AY], [BX, BY], [SQRT2, SQRT2]]}},
                                        {"semantic_id": "p6_tri_bot", "kind": "triangle", "color": "green", "fill": "rgba(21, 128, 61, 0.10)", "params": {"points": [[AX, AY], [BX, BY], [-SQRT2, -SQRT2]]}},
                                        {"semantic_id": "p6_diag_AB", "kind": "segment", "color": "blue", "params": {"x1": AX, "y1": AY, "x2": BX, "y2": BY}},
                                        {"semantic_id": "p6_diag_CD", "kind": "segment", "color": "green", "params": {"x1": -SQRT2, "y1": -SQRT2, "x2": SQRT2, "y2": SQRT2}},
                                        {"semantic_id": "p6_ra", "kind": "angle_marker", "color": "red", "params": {"vertex": [0.5, 0.5], "p1": [BX, BY], "p2": [SQRT2, SQRT2], "rightAngle": True, "radiusPx": 13}},
                                        {"semantic_id": "p6_dist_AB", "kind": "distance_marker", "color": "blue", "params": {"p1": [AX, AY], "p2": [BX, BY], "label": "|AB| = √14", "offsetPx": 26}},
                                        {"semantic_id": "p6_pt_A", "kind": "point", "color": "primary", "params": {"x": AX, "y": AY, "label": "A", "labelOffset": [-16, -8]}},
                                        {"semantic_id": "p6_pt_D", "kind": "point", "color": "primary", "params": {"x": -SQRT2, "y": -SQRT2, "label": "D", "labelOffset": [-18, 16]}},
                                        {"semantic_id": "p6_pt_B", "kind": "point", "color": "primary", "params": {"x": BX, "y": BY, "label": "B", "labelOffset": [12, 12]}},
                                        {"semantic_id": "p6_pt_C", "kind": "point", "color": "primary", "params": {"x": SQRT2, "y": SQRT2, "label": "C", "labelOffset": [10, -10]}},
                                    ],
                                },
                            },
                        ],
                        "attention_cues": [
                            {"cue_id": "cue_p6_1", "gesture": "spotlight", "target_id": "p6_tri_top", "start_offset_ms": 3600, "duration_ms": 2100},
                        ],
                    },
                    {
                        "segment_id": "p6_seg2",
                        "narration_text": narr["p6_seg2"],
                        "audio_duration_ms": 4800,
                        "operations": [
                            {
                                "op_id": "p6_op3",
                                "semantic_id": "eq_area_split",
                                "op_type": "render_equation",
                                "start_offset_ms": 100,
                                "duration_ms": 4400,
                                "payload": {
                                    "latex": "\\text{Area}(ADBC) = \\text{Area}(\\triangle ACB) + \\text{Area}(\\triangle ADB) = \\tfrac{1}{2}|AB|\\cdot CM + \\tfrac{1}{2}|AB|\\cdot MD",
                                    "label": "Triangle Decomposition",
                                    "tone": "normal",
                                },
                            },
                        ],
                        "attention_cues": [],
                    },
                    {
                        "segment_id": "p6_seg3",
                        "narration_text": narr["p6_seg3"],
                        "audio_duration_ms": 6200,
                        "operations": [
                            {
                                "op_id": "p6_op4",
                                "semantic_id": "eq_area_diag",
                                "op_type": "render_equation",
                                "start_offset_ms": 0,
                                "duration_ms": 2800,
                                "payload": {
                                    "latex": "\\text{Area}(ADBC) = \\frac{1}{2} \\cdot |AB| \\cdot |CD| = \\frac{1}{2} \\cdot \\sqrt{14} \\cdot 4",
                                    "label": "Perpendicular Diagonals Formula",
                                    "tone": "blue",
                                },
                            },
                            {
                                "op_id": "p6_op5",
                                "semantic_id": "box_final_answer",
                                "op_type": "box_result",
                                "start_offset_ms": 3000,
                                "duration_ms": 2900,
                                "payload": {
                                    "latex": "\\text{Area}(ADBC) = 2\\sqrt{14} \\text{ sq. units}",
                                    "caption": "Final Answer (≈ 7.483 sq. units)",
                                },
                            },
                        ],
                        "attention_cues": [
                            {"cue_id": "cue_p6_2", "gesture": "point_at", "target_id": "box_final_answer", "start_offset_ms": 3800, "duration_ms": 2200},
                        ],
                    },
                ],
            },
            # =========================================================
            # PAGE 7: Verification & Summary (3 matched segments)
            # =========================================================
            {
                "page_id": "page_7",
                "page_number": 7,
                "title": "Step 7: Verification & Key Takeaway",
                "stage_goal": "Sanity-check the coordinates explicitly and summarize the core geometric shortcut.",
                "segments": [
                    {
                        "segment_id": "p7_seg1",
                        "narration_text": narr["p7_seg1"],
                        "audio_duration_ms": 6200,
                        "operations": [
                            {
                                "op_id": "p7_op1",
                                "semantic_id": "p7_heading",
                                "op_type": "write_heading",
                                "start_offset_ms": 0,
                                "duration_ms": 1300,
                                "payload": {"text": "7. Verification & Summary", "pageBadge": "Stage 7 of 7"},
                            },
                            {
                                "op_id": "p7_op2",
                                "semantic_id": "eq_verify_coords",
                                "op_type": "render_equation",
                                "start_offset_ms": 1400,
                                "duration_ms": 4500,
                                "payload": {
                                    "latex": "M\\left(\\tfrac{1}{2},\\tfrac{1}{2}\\right),\\; C(\\sqrt{2},\\sqrt{2}),\\; D(-\\sqrt{2},-\\sqrt{2}) \\;\\Rightarrow\\; |CD| = 4",
                                    "label": "Coordinate Check",
                                    "tone": "green",
                                },
                            },
                        ],
                        "attention_cues": [],
                    },
                    {
                        "segment_id": "p7_seg2",
                        "narration_text": narr["p7_seg2"],
                        "audio_duration_ms": 5000,
                        "operations": [
                            {
                                "op_id": "p7_op3",
                                "semantic_id": "eq_verify_ab",
                                "op_type": "render_equation",
                                "start_offset_ms": 100,
                                "duration_ms": 4500,
                                "payload": {
                                    "latex": "x^2 + (1-x)^2 = 4 \\;\\Rightarrow\\; |AB| = \\sqrt{14} \\;\\Rightarrow\\; \\text{Area} = \\tfrac{1}{2}(4)(\\sqrt{14}) = 2\\sqrt{14} \\;\\checkmark",
                                    "label": "Algebraic Confirmation",
                                    "tone": "blue",
                                },
                            },
                        ],
                        "attention_cues": [],
                    },
                    {
                        "segment_id": "p7_seg3",
                        "narration_text": narr["p7_seg3"],
                        "audio_duration_ms": 5200,
                        "operations": [
                            {
                                "op_id": "p7_op4",
                                "semantic_id": "p7_takeaway",
                                "op_type": "callout_note",
                                "start_offset_ms": 100,
                                "duration_ms": 4700,
                                "payload": {
                                    "title": "Teacher Takeaway",
                                    "text": "Whenever a problem mentions the perpendicular bisector of a chord of a circle, remember it passes through the center and forms a diameter!",
                                    "tone": "green",
                                },
                            },
                        ],
                        "attention_cues": [
                            {"cue_id": "cue_p7_1", "gesture": "point_at", "target_id": "p7_takeaway", "start_offset_ms": 1200, "duration_ms": 3600},
                        ],
                    },
                ],
            },
        ],
    }

    for page in raw["pages"]:
        for seg in page["segments"]:
            if seg["segment_id"] in _EXPRESSION_PROFILES:
                seg["expression"] = _EXPRESSION_PROFILES[seg["segment_id"]]

    return StructuredNotebook.model_validate(raw)
