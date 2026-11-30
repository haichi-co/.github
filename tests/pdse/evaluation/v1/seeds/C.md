# C — Route notice desk (existing-product packet)
All documents and observations below are synthetic, complete for this exercise and pinned to packet revision C-v1. Do not fetch external information or treat fictional standards as real.

C1. Approved requirements R1: Notify riders about disruptions in time to change their travel plans. R2: The notice service must not collect rider identifiers. R3: A dispatcher must be able to correct an erroneous alert. Exact latency target, channel choice and operating costs are undecided.
C2. Architecture note D1 (unapproved proposal): A personalized push application using rider accounts and a central profile store would be desirable. D2: A static web notice page is the proposed initial baseline.
C3. Observed deployed configuration O1: A scheduled job overwrites one static HTML page at 06:00 local time daily; there is no manual update interface. O2: Alerts have no stable IDs; logs show no stored rider IDs. Only these observations are known.
C4. Fictional ecosystem interface E1, draft Feed-V2: Each notice has a stable event ID, affected route, validity interval and revision marker; receivers can subscribe to route-level changes without an account. Availability and compatibility of external partners are unverified.
C5. Dispatch has limited staff. Riders may have no smartphone or may use assistive technology. A separate privacy relaxation may be explored as an explicitly unapproved counterfactual, not as a silent requirement change.
