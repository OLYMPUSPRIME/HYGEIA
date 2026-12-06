# HYGEIA | FIT — Body Measurement History

**Measurement unit:** centimetres (cm)  
**Recorded sessions:** 17 August 2026, 2 September 2026, 2 December 2026  
**Latest reliable session:** 2 December 2026

---

## 1. Measurement overview

The seven tracked measurements are:

1. Shoulder
2. Chest
3. Waist
4. Abdomen
5. High hip
6. Hip
7. Thigh

**Data quality matters:** the 2 September 2026 session was explicitly confirmed by the user as incorrect. It is retained for historical reference but must not be included in progress calculations or valid trend charts.

## 2. Measurement sessions

### 17 August 2026 — Reliable

| Measurement | Value |
|---|---:|
| Shoulder | 138 cm |
| Chest | 125 cm |
| Waist | 117 cm |
| Abdomen | 132 cm |
| High hip | 120 cm |
| Hip | 131 cm |
| Thigh | 78 cm |

**Shoulder method:** full circumference around the shoulders.

### 2 September 2026 — Invalidated by user

| Measurement | Value |
|---|---:|
| Shoulder | 140 cm |
| Chest | 124 cm |
| Waist | 117 cm |
| Abdomen | 128 cm |
| High hip | 135 cm |
| Hip | 120 cm |
| Thigh | 71 cm |

**Status:** Invalidated by user. The user confirmed these measurements were incorrect.

**Handling:** Keep this record visible in historical data, clearly labelled `Invalidated by user`. Exclude it from progress calculations, averages, and default valid-trend charts.

### 2 December 2026 — Reliable / Latest

| Measurement | Value |
|---|---:|
| Shoulder | 50 cm |
| Chest | 121 cm |
| Waist | 115 cm |
| Abdomen | 131 cm |
| High hip | 128 cm |
| Hip | 124 cm |
| Thigh | 71 cm |

**Shoulder method:** front-only measurement. This is not the same method as the 17 August full-circumference measurement.

## 3. Valid comparison: 17 August to 2 December

Only compare reliable measurements with consistent measurement methods.

| Measurement | 17 Aug 2026 | 2 Dec 2026 | Difference |
|---|---:|---:|---:|
| Chest | 125 cm | 121 cm | −4 cm |
| Waist | 117 cm | 115 cm | −2 cm |
| Abdomen | 132 cm | 131 cm | −1 cm |
| High hip | 120 cm | 128 cm | +8 cm |
| Hip | 131 cm | 124 cm | −7 cm |
| Thigh | 78 cm | 71 cm | −7 cm |
| Shoulder | 138 cm (full circumference) | 50 cm (front-only) | Not comparable |

### Comparison notes

- Five of the six comparable measurements decreased.
- High hip increased by 8 cm. Recheck it at the same anatomical position and with the same method in a future session.
- Shoulder change cannot be calculated because the two sessions used different methods.
- Do not combine the centimetre changes into one total; the measurements represent different body regions.

## 4. Data rules for future entries

1. Preserve all historical sessions.
2. Record each new session with its date and unit.
3. Store the measurement method where relevant, especially for shoulder.
4. Do not compare measurements taken using different methods.
5. Exclude invalidated sessions from progress calculations and default trend charts.
6. Do not infer missing values.
7. For meaningful comparisons, use consistent anatomical landmarks, positioning, and measuring technique.
8. Keep body measurement history separate from weight history.

---

## 5. App-ready JSON data

```json
{
  "measurement_unit": "cm",
  "tracked_measurements": [
    "shoulder",
    "chest",
    "waist",
    "abdomen",
    "high_hip",
    "hip",
    "thigh"
  ],
  "measurement_history": [
    {
      "date": "2026-08-17",
      "status": "reliable",
      "unit": "cm",
      "values": {
        "shoulder": 138,
        "chest": 125,
        "waist": 117,
        "abdomen": 132,
        "high_hip": 120,
        "hip": 131,
        "thigh": 78
      },
      "methods": {
        "shoulder": "full_circumference"
      }
    },
    {
      "date": "2026-09-02",
      "status": "invalidated_by_user",
      "unit": "cm",
      "values": {
        "shoulder": 140,
        "chest": 124,
        "waist": 117,
        "abdomen": 128,
        "high_hip": 135,
        "hip": 120,
        "thigh": 71
      },
      "include_in_progress_calculations": false,
      "reason": "User confirmed these measurements were incorrect."
    },
    {
      "date": "2026-12-02",
      "status": "reliable",
      "unit": "cm",
      "values": {
        "shoulder": 50,
        "chest": 121,
        "waist": 115,
        "abdomen": 131,
        "high_hip": 128,
        "hip": 124,
        "thigh": 71
      },
      "methods": {
        "shoulder": "front_only"
      }
    }
  ]
}
```

## 6. Suggested filename

`body.md`
